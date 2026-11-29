import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { sameDriveRevision } from './browser-state'
import { matchesSnapshot, readSavedState, useSavedStateStore } from './saved-state'
import { localDriveSnapshot, readDriveSnapshot, serializeDriveSnapshot } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import { normalizeSettings } from '@/domain/settings'
import { mergeBackups, mergeUncertainUpload } from '@/domain/sync-merge'
import type { SyncChoices, SyncConflict } from '@/domain/sync-merge'
import type { DriveBackup, DriveToken } from '@/utils/google-drive'
import { DriveError, authorizeDrive, createDriveBackup, endDriveSession, offlineDrive, readDriveBackup, readDriveWrites, refreshDriveToken, saveDriveBackup, withDriveWrites } from '@/utils/google-drive'

export type DriveProblem = DriveError['code'] | 'storage' | 'busy'
type Phase = 'disconnected' | 'connecting' | 'connected' | 'saving' | 'retry' | 'reconnect'
type FileConflict = Omit<SyncConflict, 'field'> & { field: 'file-missing' | 'file-replaced' }
type Conflict = SyncConflict | FileConflict
interface MergeInputs {
  base: string
  alternate?: string
  local: string
  remote: DriveBackup | null
}
interface Review extends MergeInputs {
  conflicts: Conflict[]
  resolved?: SyncChoices
}
interface Decision {
  review: Review
  choices: SyncChoices
}
interface Session {
  token: DriveToken
  confirmed?: DriveBackup
  running?: Promise<void>
  decision?: Decision
  queued: boolean
  pull: boolean
}

const empty = localDriveSnapshot(undefined, normalizeSettings())
const emptyJson = serializeDriveSnapshot(empty)
const emptyFile = withDriveWrites(emptyJson, {})

function decodeCloud(json: string) {
  try {
    return readDriveSnapshot(json)
  }
  catch {
    throw new DriveError('invalid')
  }
}

function sameInputs(reviewed: Review | undefined, inputs: MergeInputs) {
  return reviewed?.base === inputs.base && reviewed.alternate === inputs.alternate && reviewed.local === inputs.local
    && sameDriveRevision(reviewed.remote, inputs.remote)
}

export const useDriveBackupStore = defineStore('drive-backup', () => {
  const saved = useSavedStateStore()
  const phase = ref<Phase>('disconnected')
  const problem = ref<DriveProblem>()
  const review = shallowRef<Review>()
  const conflicts = computed(() => review.value?.conflicts ?? [])
  const canReviewConflicts = computed(() => conflicts.value.length > 0 && (problem.value === 'conflict' || phase.value === 'saving'))
  const lastSaved = computed(() => {
    const time = saved.driveRevision?.updatedAt
    return time === undefined ? undefined : new Date(time)
  })
  let session: Session | undefined
  let generation = 0
  const tabs = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('c2tab-drive') : undefined

  function clearSession() {
    generation++
    session = undefined
    review.value = undefined
    problem.value = undefined
    phase.value = 'disconnected'
  }

  function fail(reason: DriveProblem) {
    problem.value = reason
    if (session && (reason === 'network' || reason === 'storage' || reason === 'busy')) {
      phase.value = 'retry'
    }
    else {
      session = undefined
      review.value = undefined
      phase.value = 'reconnect'
    }
  }

  async function withToken<T>(active: Session, operation: (token: string) => Promise<T>) {
    async function renew() {
      active.token = await refreshDriveToken()
      if (session !== active)
        throw new DriveError('auth')
    }
    if (offlineDrive && active.token.expiresAt <= Date.now() + 30000)
      await renew()
    try {
      return await operation(active.token.value)
    }
    catch (error) {
      if (!offlineDrive || !(error instanceof DriveError) || error.code !== 'auth')
        throw error
      await renew()
      return operation(active.token.value)
    }
  }

  function showReview(inputs: MergeInputs, items: Conflict[], resolved?: SyncChoices) {
    if (!sameInputs(review.value, inputs) || review.value?.resolved !== resolved)
      review.value = { ...inputs, conflicts: items, resolved }
    problem.value = 'conflict'
    phase.value = 'reconnect'
  }

  // Each pass uses one durable local snapshot and a freshly observed remote version.
  // A failed local comparison or Drive precondition restarts the entire merge.
  async function syncOnce(active: Session, pull: boolean, decision?: Decision) {
    const before = await readSavedState()
    if (active !== session)
      return 'done'
    if (!before.record.driveUsed) {
      clearSession()
      return 'done'
    }

    const { driveRevision: previous, drivePending: pending, driveClient } = before.record
    if (!driveClient) {
      await saved.enableDrive()
      return 'again'
    }
    const local = localDriveSnapshot(before.catalog, before.settings)
    const localJson = serializeDriveSnapshot(local)
    const agreed = previous ? serializeDriveSnapshot(decodeCloud(previous.json)) : emptyJson
    if (!pull && previous && !pending && localJson === agreed)
      return 'done'

    const cached = (pending && active.confirmed) || previous || active.confirmed
    const { file, previousExists } = await withToken(active, value => readDriveBackup(value, cached))
    if (session !== active)
      return 'done'
    if (!matchesSnapshot((await readSavedState()).record, before.record))
      return 'again'
    if (session !== active)
      return 'done'
    const remote = file
    const cloud = remote ? decodeCloud(remote.json) : empty
    const cloudJson = serializeDriveSnapshot(cloud)
    const writes = remote ? readDriveWrites(remote.json) : undefined
    const attempted = (pending && remote?.id === pending.id) ? pending : undefined
    const outstanding = attempted?.etag === remote?.etag ? attempted : undefined
    if (outstanding && remote && localJson !== outstanding.local) {
      // The timed-out PUT may still be running. Retire its If-Match before dropping its
      // intent or submitting a newer edit. Only one of the two requests can win.
      const fence = withDriveWrites(cloudJson, writes ?? {})
      active.confirmed = await withToken(active, value => saveDriveBackup(value, fence, remote))
      return 'again'
    }
    const confirmed = (active.confirmed && active.confirmed.id === remote?.id) ? readDriveWrites(active.confirmed.json) : undefined
    const recovered = attempted && (writes?.[driveClient] === attempted.writeId || confirmed?.[driveClient] === attempted.writeId)
    let baseJson = recovered ? attempted.local : attempted?.base ?? agreed
    const replaced = previous && remote && previous.id !== remote.id
    if (replaced && previousExists && !recovered)
      baseJson = emptyJson

    // A review applies only to the exact local, base and cloud versions shown to the user.
    const alternate = (attempted && !recovered && !writes && remote?.etag !== attempted.etag) ? attempted.local : undefined
    const inputs = { base: baseJson, alternate, local: localJson, remote }
    const reviewed = decision?.review ?? review.value
    const choices = sameInputs(reviewed, inputs) ? decision?.choices ?? reviewed?.resolved : undefined
    let merged: Backup
    if ((previous && !remote) || (replaced && !previousExists && !recovered && localJson !== cloudJson)) {
      if (!choices?.['drive:file']) {
        showReview(inputs, [{
          key: 'drive:file',
          field: remote ? 'file-replaced' : 'file-missing',
          label: 'Google Drive',
          local: remote ? JSON.stringify(local, null, 2) : null,
          cloud: remote ? JSON.stringify(cloud, null, 2) : null,
        }])
        return 'review'
      }
      if (!remote && choices['drive:file'] === 'cloud') {
        if (!await saved.disconnectDrive(before.record))
          return 'again'
        await endConnection()
        return 'done'
      }
      merged = choices['drive:file'] === 'local' ? local : cloud
    }
    else {
      const base = decodeCloud(baseJson)
      const result = alternate
        ? mergeUncertainUpload(base, decodeCloud(alternate), local, cloud, choices)
        : mergeBackups(base, local, cloud, choices)
      if (result.conflicts.length) {
        showReview(inputs, result.conflicts, choices)
        return 'review'
      }
      merged = result.backup
    }

    if (!remote) {
      // A missing file is bootstrapped without user data; simultaneous creators converge
      // on the same file at the next list before either writes any bookmarks.
      if (previous && !await saved.completeSync(before.record, merged, null))
        return 'again'
      if (session === active)
        active.confirmed = await withToken(active, value => createDriveBackup(value, emptyFile))
      return 'again'
    }

    const json = serializeDriveSnapshot(merged)
    if (cloudJson === json) {
      if (!await saved.completeSync(before.record, merged, remote))
        return 'again'
    }
    else {
      const upload = async () => {
        if (session !== active)
          return true
        // Save only intent before the conditional request. A 412 leaves the local side available for a new merge.
        const writeId = outstanding?.writeId ?? crypto.randomUUID()
        const expected = await saved.prepareUpload(before.record, { id: remote.id, etag: remote.etag, local: localJson, base: baseJson, writeId })
        if (!expected || session !== active)
          return false
        const content = withDriveWrites(json, { ...writes, [driveClient]: writeId })
        const uploaded = await withToken(active, value => saveDriveBackup(value, content, remote))
        if (session !== active)
          return true
        active.confirmed = uploaded
        return saved.completeSync(expected, merged, uploaded)
      }
      const committed = navigator.locks ? await navigator.locks.request('c2tab-drive-write', upload) : await upload()
      if (!committed)
        return 'again'
    }
    active.confirmed = undefined
    await saved.refresh()
    return 'done'
  }

  async function reconcile(active: Session, pull: boolean, decision?: Decision) {
    for (let pass = 0; pass < 4; pass++) {
      if (session !== active)
        return 'done'
      try {
        const result = await syncOnce(active, pull || pass > 0, decision)
        if (result !== 'again')
          return result
      }
      catch (error) {
        if (!(error instanceof DriveError) || error.code !== 'conflict')
          throw error
      }
    }
    return 'busy'
  }

  async function run(active: Session) {
    phase.value = 'saving'
    problem.value = undefined
    try {
      while (active.queued && session === active) {
        active.queued = false
        const { pull, decision } = active
        active.pull = false
        active.decision = undefined
        const result = await reconcile(active, pull, decision)
        if (session !== active || (result === 'review' && !active.decision))
          return
        if (result === 'busy') {
          fail('busy')
          return
        }
      }
      if (session === active) {
        review.value = undefined
        phase.value = 'connected'
      }
    }
    catch (error) {
      if (session === active)
        fail(error instanceof DriveError ? error.code : 'storage')
    }
    finally {
      active.running = undefined
    }
  }

  function sync(pull: boolean, decision?: Decision) {
    const active = session
    if (active) {
      active.queued = true
      active.pull ||= pull
      if (decision)
        active.decision = decision
      active.running ??= run(active)
      return active.running
    }
  }

  async function connect(mode: 'interactive' | 'automatic' | 'callback' = 'interactive') {
    if (session)
      return sync(true)
    if (phase.value === 'connecting')
      return
    const attempt = ++generation
    phase.value = 'connecting'
    problem.value = undefined
    try {
      const token = offlineDrive ? await refreshDriveToken() : await authorizeDrive()
      if (generation !== attempt)
        return
      if (mode === 'automatic' && !(await readSavedState()).record.driveUsed) {
        if (generation === attempt)
          clearSession()
        return
      }
      if (mode !== 'automatic')
        await saved.enableDrive()
      if (generation !== attempt)
        return
      session = { token, queued: false, pull: false }
      await sync(true)
    }
    catch (error) {
      if (generation !== attempt)
        return
      if (offlineDrive && mode === 'interactive' && error instanceof DriveError && error.code === 'auth') {
        window.location.assign('/api/drive/connect')
        return
      }
      fail(error instanceof DriveError ? error.code : 'storage')
    }
  }

  async function endConnection() {
    clearSession()
    const attempt = generation
    phase.value = 'connecting'
    try {
      tabs?.postMessage('disconnected')
      if (offlineDrive)
        await endDriveSession()
      if (generation === attempt)
        clearSession()
    }
    catch (error) {
      if (generation === attempt)
        fail(error instanceof DriveError ? error.code : 'storage')
    }
  }

  async function disconnect() {
    try {
      await saved.disconnectDrive()
      await endConnection()
    }
    catch {
      fail('storage')
    }
  }

  function resume() {
    if (session)
      return sync(true)
    if (offlineDrive && saved.driveUsed)
      return connect('automatic')
  }

  function resolveConflicts(choices: SyncChoices) {
    if (review.value)
      return sync(true, { review: review.value, choices: { ...review.value.resolved, ...choices } })
  }

  function onReturn() {
    if (document.visibilityState === 'visible')
      void resume()
  }
  tabs?.addEventListener('message', async (event) => {
    if (event.data === 'disconnected') {
      await saved.refresh()
      if (!saved.driveUsed)
        clearSession()
    }
  })
  watch([() => saved.revision, () => JSON.stringify(saved.settings)], () => {
    if (phase.value === 'connected' || phase.value === 'saving')
      void sync(false)
  })
  const poll = window.setInterval(() => {
    if (session)
      onReturn()
  }, 60000)
  window.addEventListener('online', resume)
  window.addEventListener('focus', onReturn)
  document.addEventListener('visibilitychange', onReturn)
  onScopeDispose(() => {
    tabs?.close()
    window.clearInterval(poll)
    window.removeEventListener('online', resume)
    window.removeEventListener('focus', onReturn)
    document.removeEventListener('visibilitychange', onReturn)
  })

  return { phase, lastSaved, problem, conflicts, canReviewConflicts, connect, resume, resolveConflicts, disconnect, retry: () => sync(true) }
})

import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { readBrowserState, sameDriveRevision } from './browser-state'
import { localBackupSnapshot, matchesSnapshot, useSavedStateStore } from './saved-state'
import { createBackupSnapshot, readDriveFile, readDriveSnapshot, serializeDriveSnapshot, writeDriveFile } from '@/domain/backup'
import { normalizeSettings } from '@/domain/settings'
import { mergeBackups } from '@/domain/sync-merge'
import type { DriveToken } from '@/utils/google-drive'
import { DriveError, authorizeDrive, beginDriveAuthorization, createDriveBackup, endDriveSession, offlineDrive, readDriveBackup, refreshDriveToken, saveDriveBackup, takeDriveAuthorization } from '@/utils/google-drive'

export type DriveProblem = Exclude<DriveError['code'], 'conflict'> | 'storage' | 'busy' | 'file-changed'
type Phase = 'paused' | 'disconnected' | 'connecting' | 'connected' | 'saving' | 'retry' | 'reconnect'
interface Session {
  token: DriveToken
  running?: Promise<void>
  queued: boolean
  pull: boolean
}

const empty = createBackupSnapshot(undefined, normalizeSettings())
const emptyFile = writeDriveFile(empty, {})

function decodeCloud(json: string) {
  try {
    return readDriveFile(json)
  }
  catch {
    throw new DriveError('invalid')
  }
}

function tokenIsCurrent(token?: DriveToken): token is DriveToken {
  return token !== undefined && token.expiresAt > Date.now() + 30000
}

function driveProblem(error: unknown): DriveProblem {
  if (!(error instanceof DriveError))
    return 'storage'
  return error.code === 'conflict' ? 'busy' : error.code
}

export const useDriveBackupStore = defineStore('drive-backup', () => {
  const saved = useSavedStateStore()
  let pendingAuthorization = offlineDrive ? takeDriveAuthorization() : null
  const phase = ref<Phase>('disconnected')
  const problem = ref<DriveProblem>()
  const lastSaved = computed(() => {
    const time = saved.driveRevision?.updatedAt
    return time === undefined ? undefined : new Date(time)
  })
  let session: Session | undefined
  let pausedToken: DriveToken | undefined
  let generation = 0
  const tabs = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('c2tab-drive') : undefined

  function clearSession(status?: 'paused' | 'file-changed') {
    generation++
    pausedToken = status === 'paused' ? session?.token ?? pausedToken : undefined
    session = undefined
    problem.value = status === 'file-changed' ? status : undefined
    phase.value = status === 'file-changed' ? 'reconnect' : status ?? 'disconnected'
  }

  if (saved.driveStatus !== 'enabled')
    clearSession(saved.driveStatus)

  function fail(reason: DriveProblem) {
    problem.value = reason
    if (session && (reason === 'network' || reason === 'storage' || reason === 'busy')) {
      phase.value = 'retry'
    }
    else {
      generation++
      session = undefined
      pausedToken = undefined
      phase.value = 'reconnect'
    }
  }

  async function withToken<T>(active: Session, operation: (token: string) => Promise<T>) {
    async function renew() {
      active.token = await refreshDriveToken()
      if (session !== active)
        throw new DriveError('auth')
    }
    if (offlineDrive && !tokenIsCurrent(active.token))
      await renew()
    try {
      return await operation(active.token.value)
    }
    catch (error) {
      if (session !== active || !offlineDrive || !(error instanceof DriveError) || error.code !== 'auth')
        throw error
      await renew()
      return operation(active.token.value)
    }
  }

  // Each pass uses one durable local snapshot and a freshly observed remote version.
  // A failed local comparison or Drive precondition restarts the entire merge.
  async function syncOnce(active: Session, pull: boolean) {
    const before = await readBrowserState()
    if (active !== session)
      return 'done'
    if (before.driveStatus !== 'enabled') {
      clearSession(before.driveStatus)
      return 'done'
    }

    const { driveRevision: previous, drivePending: pending, driveClient } = before
    const local = localBackupSnapshot(before, 'sync')
    const localJson = serializeDriveSnapshot(local)
    const receipt = previous && readDriveFile(previous.json)
    const journal = pending && { local: readDriveSnapshot(pending.local), base: readDriveSnapshot(pending.base) }
    if (!pull && receipt && !pending && localJson === serializeDriveSnapshot(receipt.backup))
      return 'done'

    const known = (pending && pending.id !== previous?.id) ? pending : previous
    const result = await withToken(active, value => readDriveBackup(value, known))
    if (!matchesSnapshot(await readBrowserState(), before))
      return 'again'
    if (session !== active)
      return 'done'
    if (result.kind === 'file-changed') {
      if (!await saved.pauseDrive('file-changed', before))
        return 'again'
      tabs?.postMessage('connection-changed')
      if (session === active)
        fail('file-changed')
      return 'done'
    }
    if (result.kind === 'empty') {
      // Drive permits duplicate names. Re-list empty creations before writing any user data.
      await withToken(active, value => createDriveBackup(value, emptyFile))
      return 'again'
    }

    const { file: remote } = result
    const { backup: cloud, writes } = (receipt && sameDriveRevision(previous, remote)) ? receipt : decodeCloud(remote.json)
    const cloudJson = serializeDriveSnapshot(cloud)
    const attempted = (pending && remote.id === pending.id) ? pending : undefined
    const outstanding = attempted?.etag === remote.etag ? attempted : undefined
    if (outstanding && localJson !== outstanding.local) {
      // The timed-out PUT may still be running. Retire its If-Match before dropping its
      // intent or submitting a newer edit. Only one of the two requests can win.
      await withToken(active, value => saveDriveBackup(value, remote.json, remote))
      return 'again'
    }
    let base = receipt?.backup ?? empty
    if (attempted && journal)
      base = writes[driveClient] === attempted.writeId ? journal.local : journal.base
    else if (known && remote.id !== known.id)
      base = empty
    const merged = mergeBackups(base, local, cloud)
    const json = serializeDriveSnapshot(merged)
    if (cloudJson === json) {
      if (!await saved.completeSync(before, merged, remote))
        return 'again'
    }
    else {
      const upload = async () => {
        if (session !== active)
          return true
        // Save only intent before the conditional request. A 412 leaves the local side available for a new merge.
        const writeId = outstanding?.writeId ?? crypto.randomUUID()
        const expected = await saved.prepareUpload(before, { id: remote.id, etag: remote.etag, local: localJson, base: serializeDriveSnapshot(base), writeId })
        if (!expected || session !== active)
          return false
        const content = writeDriveFile(merged, { ...writes, [driveClient]: writeId })
        const uploaded = await withToken(active, value => saveDriveBackup(value, content, remote))
        if (session !== active)
          return true
        return saved.completeSync(expected, merged, uploaded)
      }
      const committed = navigator.locks ? await navigator.locks.request('c2tab-drive-write', upload) : await upload()
      if (!committed)
        return 'again'
    }
    await saved.refresh()
    return 'done'
  }

  async function reconcile(active: Session, pull: boolean) {
    for (let pass = 0; pass < 4; pass++) {
      if (session !== active)
        return 'done'
      try {
        const result = await syncOnce(active, pull || pass > 0)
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
        const { pull } = active
        active.pull = false
        const result = await reconcile(active, pull)
        if (session !== active)
          return
        if (result === 'busy') {
          fail('busy')
          return
        }
      }
      if (session === active)
        phase.value = 'connected'
    }
    catch (error) {
      if (session === active)
        fail(driveProblem(error))
    }
    finally {
      active.running = undefined
    }
  }

  function sync(pull: boolean) {
    const active = session
    if (active) {
      active.queued = true
      active.pull ||= pull
      active.running ??= run(active)
      return active.running
    }
  }

  async function connect(mode: 'interactive' | 'automatic' | 'callback' = 'interactive', { fromHome = false } = {}) {
    if (session)
      return sync(true)
    if (phase.value === 'connecting')
      return
    const cached = tokenIsCurrent(pausedToken) ? pausedToken : undefined
    if (mode === 'automatic' && !offlineDrive && !cached)
      return
    const authorization = mode === 'callback' ? pendingAuthorization : null
    const intent = mode === 'callback' ? authorization?.intent : saved.driveIntent
    pendingAuthorization = null
    if (!intent || (mode === 'callback' && intent !== saved.driveIntent))
      return
    const attempt = ++generation
    phase.value = 'connecting'
    problem.value = undefined
    try {
      const token = cached ?? await (offlineDrive ? refreshDriveToken() : authorizeDrive())
      if (generation !== attempt)
        return
      const enabled = mode === 'automatic'
        ? (await readBrowserState()).driveStatus === 'enabled'
        : await saved.enableDrive(intent)
      if (!enabled) {
        if (generation === attempt) {
          const { driveStatus } = await saved.refresh(true)
          if (generation === attempt && driveStatus !== 'enabled')
            clearSession(driveStatus)
        }
        return
      }
      if (generation !== attempt)
        return
      pausedToken = undefined
      if (mode !== 'automatic' && intent !== 'connect')
        tabs?.postMessage('connection-changed')
      session = { token, queued: false, pull: false }
      await sync(true)
      return authorization?.fromHome ? 'home' : undefined
    }
    catch (error) {
      if (generation !== attempt)
        return
      if (offlineDrive && mode === 'interactive' && error instanceof DriveError && error.code === 'auth') {
        beginDriveAuthorization(intent, fromHome)
        return
      }
      fail(driveProblem(error))
    }
  }

  async function pause() {
    if (phase.value !== 'connected')
      return
    try {
      if (await saved.pauseDrive('paused')) {
        clearSession('paused')
        tabs?.postMessage('connection-changed')
      }
    }
    catch {
      fail('storage')
    }
  }

  async function endConnection() {
    clearSession()
    const attempt = generation
    phase.value = 'connecting'
    try {
      tabs?.postMessage('connection-changed')
      if (offlineDrive)
        await endDriveSession()
      if (generation === attempt)
        clearSession()
    }
    catch (error) {
      if (generation === attempt)
        fail(driveProblem(error))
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
    if (phase.value === 'paused')
      return
    if (session)
      return sync(true)
    if (offlineDrive && saved.driveStatus === 'enabled')
      return connect('automatic')
  }

  function onReturn() {
    if (document.visibilityState === 'visible')
      void resume()
  }
  tabs?.addEventListener('message', async (event) => {
    if (event.data === 'connection-changed') {
      const { driveStatus } = await saved.refresh(true)
      if (driveStatus !== 'enabled') {
        clearSession(driveStatus)
      }
      else if (phase.value === 'paused') {
        phase.value = 'disconnected'
        void connect('automatic')
      }
      else if (problem.value === 'file-changed') {
        clearSession()
      }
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

  return { phase, lastSaved, problem, connect, pause, resume, disconnect }
})

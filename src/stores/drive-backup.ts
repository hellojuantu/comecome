import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { sameDriveRevision } from './browser-state'
import type { BrowserState } from './browser-state'
import { useSettingStore } from './setting'
import { useSiteStore } from './site'
import { readBackup, writeBackup } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import type { DriveBackup, DriveToken } from '@/utils/google-drive'
import { DriveError, authorizeDrive, endDriveSession, offlineDrive, readDriveBackup, refreshDriveToken, saveDriveBackup } from '@/utils/google-drive'

export type DriveProblem = DriveError['code'] | 'storage'
type Phase = 'disconnected' | 'connecting' | 'connected' | 'saving' | 'retry' | 'reconnect'
type PendingUpload = {
  previous: BrowserState['driveRevision']
  digest: string
} & ({ attempted: string } | { uploaded: DriveBackup })
interface Session {
  token: DriveToken
  remote: DriveBackup | null
  pending?: PendingUpload
}

async function backupDigest(json: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

export const useDriveBackupStore = defineStore('drive-backup', () => {
  const site = useSiteStore()
  const preferences = useSettingStore()
  const phase = ref<Phase>('disconnected')
  const problem = ref<DriveProblem>()
  const lastSaved = computed(() => {
    const time = preferences.driveRevision?.updatedAt
    return time === undefined ? undefined : new Date(time)
  })
  let session: Session | undefined
  let expiredFile: Pick<DriveBackup, 'id' | 'etag'> | undefined
  let notifyProblem: ((problem: DriveProblem) => void) | undefined
  let dirty = false
  let generation = 0
  const tabs = (offlineDrive && typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('c2tab-drive') : undefined
  tabs?.addEventListener('message', (event) => {
    if (event.data === 'disconnected') {
      clearSession()
      void site.refreshSavedState().catch(() => fail(new Error('storage')))
    }
  })

  async function useToken<T>(active: Pick<Session, 'token'>, operation: (value: string) => Promise<T>) {
    const attempt = generation
    async function renew() {
      active.token = await refreshDriveToken()
      if (generation !== attempt)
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

  async function readConnectionBackup(active: Session, local: Awaited<ReturnType<typeof site.readSavedState>>, attempt: number) {
    const receipt = offlineDrive ? local.record.driveRevision : undefined
    let cached: { id: string; etag: string; digest: string; json: string } | undefined
    if (receipt?.digest) {
      const json = writeBackup(local.catalog, local.settings)
      if (receipt.digest === await backupDigest(json))
        cached = { id: receipt.id, etag: receipt.etag, digest: receipt.digest, json }
    }
    if (attempt !== generation)
      return null
    const remote = await useToken(active, value => readDriveBackup(value, cached))
    if (!remote)
      return null
    if (cached && sameDriveRevision(remote, cached))
      return { remote, digest: cached.digest }

    let backup: Backup
    try {
      backup = readBackup(remote.json)
    }
    catch {
      throw new DriveError('invalid')
    }
    remote.json = writeBackup(backup.data ?? undefined, backup.settings)
    return { remote, backup, digest: await backupDigest(remote.json) }
  }

  function clearSession() {
    generation++
    session = undefined
    expiredFile = undefined
    notifyProblem = undefined
    dirty = false
    phase.value = 'disconnected'
    problem.value = undefined
  }

  function fail(error: unknown) {
    problem.value = error instanceof DriveError ? error.code : 'storage'
    if (session && (problem.value === 'network' || problem.value === 'storage')) {
      phase.value = 'retry'
    }
    else {
      if (session?.remote && problem.value === 'auth')
        expiredFile = { id: session.remote.id, etag: session.remote.etag }
      session = undefined
      phase.value = 'reconnect'
    }
    notifyProblem?.(problem.value)
  }

  async function recordUpload(active: Session, { previous, digest }: PendingUpload, remote: DriveBackup) {
    active.remote = remote
    active.pending = { previous, digest, uploaded: remote }
    const recorded = await preferences.rememberDrive(true, { ...remote, digest }, { driveUsed: true, driveRevision: previous })
    active.pending = undefined
    if (!recorded && session === active)
      dirty = true
  }

  async function reconcileUpload(active: Session, pending: PendingUpload) {
    const remote = await useToken(active, token => readDriveBackup(token, active.remote ?? undefined))
    const current = offlineDrive ? (await site.readSavedState()).record : undefined
    if (session !== active)
      return
    if (current && !current.driveUsed) {
      clearSession()
      return
    }
    const receipt = current?.driveRevision
    if (remote && receipt && !sameDriveRevision(receipt, pending.previous) && sameDriveRevision(remote, receipt)) {
      active.remote = remote
      active.pending = undefined
      await site.refreshSavedState()
    }
    else if ('uploaded' in pending) {
      if (!sameDriveRevision(remote, pending.uploaded))
        throw new DriveError('conflict')
      await recordUpload(active, pending, pending.uploaded)
    }
    else if (sameDriveRevision(remote, active.remote)) {
      // Drive still has the pre-upload revision. Save the latest local snapshot against it.
      active.pending = undefined
    }
    else if (remote && (!active.remote || remote.id === active.remote.id) && remote.json === pending.attempted) {
      await recordUpload(active, pending, { ...remote, updatedAt: remote.updatedAt ?? Date.now() })
    }
    else {
      throw new DriveError('conflict')
    }
  }

  async function saveChanges(active: Session) {
    const state = await site.readSavedState()
    if (session !== active)
      return
    if (offlineDrive && !state.record.driveUsed) {
      clearSession()
      return
    }
    if (active.pending) {
      await reconcileUpload(active, active.pending)
      if (session === active)
        dirty = true
      return
    }
    const json = writeBackup(state.catalog, state.settings)
    // A different tab on this device may have finished a backup since our last write.
    const known = state.record.driveRevision
    if (offlineDrive && known && !sameDriveRevision(known, active.remote)) {
      const remote = await useToken(active, readDriveBackup)
      if (!sameDriveRevision(remote, known))
        throw new DriveError('conflict')
      active.remote = remote
    }
    if (session !== active || json === active.remote?.json)
      return
    const digest = await backupDigest(json)
    if (session !== active)
      return
    const pending = { previous: known, digest, attempted: json }
    active.pending = pending
    const remote = await useToken(active, value => saveDriveBackup(value, json, active.remote))
    if (session !== active)
      return
    await recordUpload(active, pending, remote)
  }

  async function save() {
    const active = session
    if (!active)
      return
    dirty = true
    if (phase.value === 'saving')
      return

    phase.value = 'saving'
    problem.value = undefined
    try {
      while (dirty) {
        if (session !== active)
          return
        dirty = false
        if (offlineDrive && navigator.locks)
          await navigator.locks.request('c2tab-drive-write', () => saveChanges(active))
        else
          await saveChanges(active)
      }
      if (session === active)
        phase.value = 'connected'
    }
    catch (error) {
      if (session === active)
        fail(error)
    }
  }

  async function connect(
    confirmRestore?: (backup: Backup) => boolean,
    onProblem?: (problem: DriveProblem) => void,
    mode: 'interactive' | 'automatic' | 'callback' = 'interactive',
  ) {
    if (phase.value !== 'disconnected' && phase.value !== 'reconnect')
      return
    const reviewingCloud = mode === 'interactive' && problem.value === 'conflict'
    const attempt = ++generation
    notifyProblem = onProblem
    phase.value = 'connecting'
    problem.value = undefined
    try {
      let token: DriveToken
      try {
        token = offlineDrive ? await refreshDriveToken() : await authorizeDrive()
      }
      catch (error) {
        if (attempt !== generation)
          return
        if (offlineDrive && mode === 'interactive' && error instanceof DriveError && error.code === 'auth') {
          window.location.assign('/api/drive/connect')
          return
        }
        throw error
      }
      const active: Session = { token, remote: null }
      let local = await site.readSavedState()
      while (attempt === generation) {
        if (mode === 'automatic' && !local.record.driveUsed) {
          clearSession()
          return
        }
        const beforeRead = local.record
        const downloaded = await readConnectionBackup(active, local, attempt).catch((error: unknown) => {
          if (offlineDrive && error instanceof DriveError && error.code === 'conflict')
            return error
          throw error
        })
        local = await site.readSavedState()
        if (attempt !== generation)
          return
        const current = local.record
        if (beforeRead.driveUsed && !current.driveUsed) {
          clearSession()
          await site.refreshSavedState()
          return
        }

        const recorded = current.driveRevision
        const receiptChanged = !sameDriveRevision(beforeRead.driveRevision, recorded)
        if (receiptChanged) {
          await site.refreshSavedState()
          if (attempt !== generation)
            return
        }
        if (downloaded instanceof DriveError) {
          if (receiptChanged)
            continue
          throw downloaded
        }
        const remote = downloaded?.remote ?? null
        const sameRevision = sameDriveRevision(remote, recorded)
        // Retry a superseded download unless it already matches the new local receipt.
        if (offlineDrive && receiptChanged && !sameRevision)
          continue

        const known = offlineDrive ? recorded : expiredFile
        const backup = downloaded?.backup
        let restore: Backup | undefined
        if (backup && remote && !sameDriveRevision(remote, known) && remote.json !== writeBackup(local.catalog, local.settings)) {
          if (!confirmRestore)
            throw new DriveError('conflict')
          if (!confirmRestore(backup)) {
            clearSession()
            await site.refreshSavedState()
            if (offlineDrive && !preferences.driveUsed)
              await endDriveSession()
            return
          }
          const reviewed = await useToken(active, value => readDriveBackup(value, remote))
          if (!sameDriveRevision(reviewed, remote))
            throw new DriveError('conflict')
          restore = backup
        }
        if (!remote && (mode === 'automatic' || (known && !reviewingCloud)))
          throw new DriveError('conflict')
        if (attempt !== generation)
          return

        const revision = downloaded
          ? {
              id: downloaded.remote.id,
              etag: downloaded.remote.etag,
              digest: downloaded.digest,
              updatedAt: downloaded.remote.updatedAt ?? (sameRevision ? recorded?.updatedAt : undefined),
            }
          : undefined
        let acknowledged = true
        if (restore && revision)
          acknowledged = await site.restoreSavedState(restore.data ?? undefined, restore.settings, { expected: current, revision })
        else if (!current.driveUsed || !sameRevision || revision?.digest !== recorded?.digest || revision?.updatedAt !== recorded?.updatedAt)
          acknowledged = await preferences.rememberDrive(true, revision, current)
        if (!acknowledged) {
          await site.refreshSavedState()
          if (attempt !== generation)
            return
          if (current.driveUsed && !preferences.driveUsed) {
            clearSession()
            return
          }
          if (restore)
            throw new DriveError('conflict')
          continue
        }
        if (attempt !== generation)
          return
        expiredFile = undefined
        active.remote = remote
        session = active
        await save()
        return
      }
    }
    catch (error) {
      if (attempt === generation)
        fail(error)
    }
  }

  async function disconnect() {
    const notify = notifyProblem
    clearSession()
    try {
      if (offlineDrive)
        await endDriveSession()
      await preferences.rememberDrive(false)
      tabs?.postMessage('disconnected')
    }
    catch (error) {
      notifyProblem = notify
      fail(error)
    }
  }

  function resume() {
    if (phase.value === 'retry') {
      void save()
      return
    }
    if (offlineDrive && preferences.driveUsed)
      void connect(undefined, undefined, 'automatic')
  }

  function handleChange() {
    if (phase.value === 'connected' || phase.value === 'saving')
      void save()
  }

  // Pinia owns this watcher so navigation away from preferences keeps backups active.
  watch([() => site.committedRevision, () => preferences.settings], handleChange)
  function checkOnReturn() {
    if (document.visibilityState === 'visible')
      handleChange()
  }
  window.addEventListener('online', resume)
  window.addEventListener('focus', checkOnReturn)
  document.addEventListener('visibilitychange', checkOnReturn)
  onScopeDispose(() => {
    tabs?.close()
    window.removeEventListener('online', resume)
    window.removeEventListener('focus', checkOnReturn)
    document.removeEventListener('visibilitychange', checkOnReturn)
  })

  return { phase, lastSaved, problem, connect, resume, disconnect, retry: save }
})

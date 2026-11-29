import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useSettingStore } from './setting'
import { useSiteStore } from './site'
import { readBackup, writeBackup } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import type { DriveBackup, DriveToken } from '@/utils/google-drive'
import { DriveError, authorizeDrive, endDriveSession, offlineDrive, readDriveBackup, refreshDriveToken, saveDriveBackup } from '@/utils/google-drive'

export type DriveProblem = DriveError['code'] | 'storage'
type Phase = 'disconnected' | 'connecting' | 'connected' | 'saving' | 'retry' | 'reconnect'
interface Session {
  token: DriveToken
  remote: DriveBackup | null
  savedJson: string | null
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

  async function snapshot() {
    const { catalog, settings } = await site.readSavedState()
    return writeBackup(catalog, settings)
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

  async function saveChanges(active: Session) {
    const state = await site.readSavedState()
    if (session !== active)
      return
    if (offlineDrive && !state.driveUsed) {
      clearSession()
      return
    }
    const json = writeBackup(state.catalog, state.settings)
    // A different tab on this device may have finished a backup since our last write.
    const known = state.driveRevision
    if (offlineDrive && known && (known.id !== active.remote?.id || known.etag !== active.remote.etag)) {
      const remote = await useToken(active, readDriveBackup)
      if (!remote || remote.id !== known.id || remote.etag !== known.etag)
        throw new DriveError('conflict')
      active.remote = remote
      active.savedJson = remote.json
    }
    if (session !== active || json === active.savedJson)
      return
    const remote = await useToken(active, value => saveDriveBackup(value, json, active.remote))
    if (session !== active)
      return
    active.remote = remote
    active.savedJson = json
    await preferences.rememberDrive(true, remote)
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
      const active: Session = { token, remote: null, savedJson: null }
      const remote = await useToken(active, readDriveBackup)
      if (attempt !== generation)
        return
      const known = offlineDrive ? preferences.driveRevision : expiredFile
      if (remote) {
        let backup: Backup
        try {
          backup = readBackup(remote.json)
        }
        catch {
          throw new DriveError('invalid')
        }
        active.savedJson = writeBackup(backup.data ?? undefined, backup.settings)
        const sameFile = remote.id === known?.id && remote.etag === known.etag
        if (!sameFile && active.savedJson !== await snapshot()) {
          if (!confirmRestore)
            throw new DriveError('conflict')
          if (!confirmRestore(backup)) {
            clearSession()
            if (offlineDrive && !preferences.driveUsed)
              await endDriveSession()
            return
          }
          await site.restoreSavedState(backup.data ?? undefined, backup.settings)
        }
      }
      else if (mode === 'automatic' || (known && !reviewingCloud)) {
        // A deleted or missing cloud file needs an explicit decision before re-creation.
        throw new DriveError('conflict')
      }
      if (attempt !== generation)
        return
      const recorded = preferences.driveRevision
      if (!preferences.driveUsed || remote?.etag !== recorded?.etag || remote?.id !== recorded?.id
        || (remote?.updatedAt !== undefined && remote.updatedAt !== recorded?.updatedAt))
        await preferences.rememberDrive(true, remote ?? undefined)
      if (attempt !== generation)
        return
      expiredFile = undefined
      active.remote = remote
      session = active
      await save()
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

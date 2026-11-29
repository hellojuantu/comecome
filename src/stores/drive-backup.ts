import { defineStore } from 'pinia'
import { onScopeDispose, ref, watch } from 'vue'
import { useSettingStore } from './setting'
import { useSiteStore } from './site'
import { readBackup, writeBackup } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import type { DriveBackup } from '@/utils/google-drive'
import { DriveError, authorizeDrive, readDriveBackup, saveDriveBackup } from '@/utils/google-drive'

export type DriveProblem = DriveError['code'] | 'storage'
type Phase = 'disconnected' | 'connecting' | 'connected' | 'saving' | 'retry' | 'reconnect'
interface Session {
  token: string
  remote: DriveBackup | null
  savedJson: string | null
}

export const useDriveBackupStore = defineStore('drive-backup', () => {
  const site = useSiteStore()
  const preferences = useSettingStore()
  const phase = ref<Phase>('disconnected')
  const problem = ref<DriveProblem>()
  const lastSaved = ref<Date>()
  let session: Session | undefined
  let expiredFile: Pick<DriveBackup, 'id' | 'etag'> | undefined
  let notifyProblem: ((problem: DriveProblem) => void) | undefined
  let dirty = false

  async function snapshot() {
    const { catalog, settings } = await site.readSavedState()
    return writeBackup(catalog, settings)
  }

  function clearSession() {
    session = undefined
    expiredFile = undefined
    notifyProblem = undefined
    dirty = false
    phase.value = 'disconnected'
    problem.value = undefined
    lastSaved.value = undefined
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
        dirty = false
        const json = await snapshot()
        if (session !== active)
          return
        if (json !== active.savedJson) {
          const remote = await saveDriveBackup(active.token, json, active.remote)
          if (session !== active)
            return
          active.remote = remote
          active.savedJson = json
          lastSaved.value = new Date()
        }
      }
      if (session === active)
        phase.value = 'connected'
    }
    catch (error) {
      if (session === active)
        fail(error)
    }
  }

  async function connect(confirmRestore: (backup: Backup) => boolean, onProblem: (problem: DriveProblem) => void) {
    if (phase.value !== 'disconnected' && phase.value !== 'reconnect')
      return
    notifyProblem = onProblem
    phase.value = 'connecting'
    problem.value = undefined
    lastSaved.value = undefined
    try {
      const token = await authorizeDrive()
      const remote = await readDriveBackup(token)
      let savedJson: string | null = null
      if (remote) {
        let backup: Backup
        try {
          backup = readBackup(remote.json)
        }
        catch {
          throw new DriveError('invalid')
        }
        savedJson = writeBackup(backup.data ?? undefined, backup.settings)
        // Renewing an expired token can resume pending local edits if Drive still has the acknowledged file.
        const sameFile = remote.id === expiredFile?.id && remote.etag === expiredFile.etag
        if (!sameFile && savedJson !== await snapshot()) {
          if (!confirmRestore(backup)) {
            clearSession()
            return
          }
          await site.restoreSavedState(backup.data ?? undefined, backup.settings)
        }
      }
      if (!preferences.driveUsed)
        await preferences.rememberDrive(true)
      expiredFile = undefined
      session = { token, remote, savedJson }
      await save()
    }
    catch (error) {
      fail(error)
    }
  }

  async function disconnect() {
    const notify = notifyProblem
    clearSession()
    try {
      await preferences.rememberDrive(false)
    }
    catch {
      notify?.('storage')
    }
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
  window.addEventListener('focus', checkOnReturn)
  document.addEventListener('visibilitychange', checkOnReturn)
  onScopeDispose(() => {
    window.removeEventListener('focus', checkOnReturn)
    document.removeEventListener('visibilitychange', checkOnReturn)
  })

  return { phase, lastSaved, problem, connect, disconnect, retry: save }
})

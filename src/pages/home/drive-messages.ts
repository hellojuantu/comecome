import type { DriveProblem } from '@/stores/drive-backup'

export const driveProblems: Record<DriveProblem, [string, string]> = {
  'file-changed': ['云端同步文件已变更。同步已暂停，本机数据已保留。', 'Your Drive sync file changed. Your local data is safe.'],
  'auth': ['未获得 Google Drive 授权。', 'Google Drive authorization is required.'],
  'busy': ['云端文件仍在更新，请重试同步。', 'The Drive file is still changing. Retry sync.'],
  'config': ['此版本尚未配置 Google Drive。', 'Google Drive is not configured for this site.'],
  'network': ['无法连接 Google Drive。', 'Could not reach Google Drive.'],
  'invalid': ['云端文件不是有效的 C2Tab 同步文件。', 'The Drive file is not a valid C2Tab sync file.'],
  'storage': ['无法读取或保存本机数据。', 'Could not read or save your local data.'],
}

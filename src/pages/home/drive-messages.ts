import type { DriveProblem } from '@/stores/drive-backup'

export const lastCloudUpdateLabel = ['云端上次更新', 'Last cloud update'] as const

export const syncChangeNotice = [
  '本机同步后，这些更改也可能影响其他已连接的设备。',
  'When this device syncs, these changes may also affect your other connected devices.',
] as const

export const driveProblems: Record<DriveProblem, [string, string]> = {
  'file-changed': ['找不到上次同步的 Google Drive 文件。本机书签和设置已保留。', 'C2Tab couldn’t find the previous sync file in Google Drive. Your bookmarks and settings are still on this device.'],
  'auth': ['未获得 Google Drive 授权。', 'Google Drive authorization is required.'],
  'busy': ['同步期间数据又有更改，请重试。', 'The data changed during sync. Try again.'],
  'config': ['此版本尚未配置 Google Drive。', 'Google Drive is not configured for this site.'],
  'network': ['无法连接 Google Drive。', 'Could not reach Google Drive.'],
  'invalid': ['云端文件不是有效的 C2Tab 同步文件。', 'The Drive file is not a valid C2Tab sync file.'],
  'storage': ['无法读取或保存本机数据。', 'Could not read or save your local data.'],
}

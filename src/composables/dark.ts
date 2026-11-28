import type { DarkMode } from '@/types'
import { usePreferredColorScheme } from '@vueuse/core'

export const isDark = useDark()

function currentSiteStyle() {
  const settingStore = useSettingStore()
  return (settingStore.getSettingItem('siteStyle').value as DarkMode).enName
}

export function toggleSiteSytle() {
  const siteStyle = currentSiteStyle()
  if (siteStyle == 'auto') {
    const colorScheme = usePreferredColorScheme()
    if (colorScheme.value == 'light')
      isDark.value = false
    else if (colorScheme.value === 'dark')
      isDark.value = true
  }
  else if (siteStyle == 'dark') {
    isDark.value = true
  }
  else {
    isDark.value = false
  }
}

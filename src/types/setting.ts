export type Language = 'zh-CN' | 'en'
export type CatalogSource = 'global' | 'custom'

export interface Settings {
  catalogSource: CatalogSource
  locale: Language | 'auto'
  openInNewTab: boolean
  showBanner: boolean
  theme: string
  iconStyle: string
  siteStyle: string
}

export interface SettingItem<T> {
  name: string
  enName: string
  value: T
}

export interface Theme {
  primaryC: string
  primaryLightC: string
  primaryDarkC: string
  siteHoverC: string
  settingBorderC: string
  settingGroupBgC: string
  bgC: string
  mainBgC: string
  buttonC: string
  categoryC: string
}

export interface IconStyle {
  name: string
  enName: string
  style: { opacity?: string; filter?: string }
}

export interface DarkMode {
  name: string
  enName: string
}

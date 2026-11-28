export type Language = 'zh-CN' | 'en'
export type BuiltInCatalogSource = 'mainland' | 'global'
export type CatalogSource = BuiltInCatalogSource | 'custom'

export interface Settings {
  catalogSource: CatalogSource | 'language'
  locale: Language | 'auto'
  autocomplete: boolean
  openInNewTab: boolean
  showBanner: boolean
  theme: string
  search: string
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

export interface Search {
  name: string
  enName: string
  url: string
  key: string
  favicon: string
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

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

export interface Theme {
  primaryC: string
  primaryLightC: string
  siteHoverC: string
  bgC: string
  mainBgC: string
}

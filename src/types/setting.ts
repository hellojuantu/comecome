import type { Provider } from './launcher'

export type Language = 'zh-CN' | 'en'
export type CatalogSource = 'global' | 'custom'

export interface Settings {
  catalogSource: CatalogSource
  defaultProvider: Provider
  googleAutocomplete: boolean
  locale: Language | 'auto'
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

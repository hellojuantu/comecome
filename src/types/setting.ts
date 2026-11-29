import type { Provider } from './launcher'

export type Language = 'zh-CN' | 'en'

export interface Settings {
  catalogSource: 'global' | 'custom'
  defaultProvider: Provider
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

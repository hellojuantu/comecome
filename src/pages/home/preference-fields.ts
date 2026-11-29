import { providerOptions } from '@/domain/search-launcher'
import { appearanceChoices, catalogSourceChoices, iconChoices, languageChoices, themeChoices } from '@/domain/settings'
import type { SettingChoice } from '@/domain/settings'
import type { Settings } from '@/types'

export const preferenceFields = {
  locale: { title: ['界面语言', 'Interface language'], options: languageChoices },
  theme: { title: ['主题配色', 'Theme palette'], options: themeChoices },
  siteStyle: { title: ['明暗模式', 'Appearance'], options: appearanceChoices },
  defaultProvider: {
    title: ['默认 AI 或搜索平台', 'Default AI or search engine'],
    options: providerOptions.map(item => ({ value: item.value, zh: item.label, en: item.label })),
  },
  catalogSource: { title: ['目录来源', 'Catalog source'], options: catalogSourceChoices },
  iconStyle: { title: ['站点图标', 'Link icons'], options: iconChoices },
} satisfies {
  [Key in keyof Settings]: { title: [string, string]; options: readonly SettingChoice<Settings[Key]>[] }
}

export function isPreferenceField(field: string): field is keyof Settings {
  return Object.hasOwn(preferenceFields, field)
}

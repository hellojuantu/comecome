import { providers } from '../types/launcher.ts'
import type { Settings, Theme } from '../types/setting'

export interface SettingChoice<Value extends string = string> {
  value: Value
  zh: string
  en: string
}

type ThemeChoice = SettingChoice & { colors: Theme }
type IconChoice = SettingChoice & { style: { opacity?: string; filter?: string } }

export const themeChoices: readonly ThemeChoice[] = [
  {
    value: 'MoonWhite',
    zh: '月白',
    en: 'Moon White',
    colors: {
      primaryC: '#5e5e5e',
      primaryLightC: '#777777',
      siteHoverC: '#94949430',
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
  {
    value: 'EarlySpring',
    zh: '初春',
    en: 'Early Spring',
    colors: {
      primaryC: '#0d9488',
      primaryLightC: '#37a399',
      siteHoverC: '#37a39922',
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
  {
    value: 'VastOcean',
    zh: '瀚海',
    en: 'Vast Ocean',
    colors: {
      primaryC: '#146C94',
      primaryLightC: '#1a8dc2',
      siteHoverC: '#1a8dc222',
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
  {
    value: 'EndlessDesert',
    zh: '大漠',
    en: 'Endless Desert',
    colors: {
      primaryC: '#bc6c25',
      primaryLightC: '#d47a2a',
      siteHoverC: '#d47a2a22',
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
]

export const iconChoices: readonly IconChoice[] = [
  { value: 'Vivid', zh: '鲜艳', en: 'Vivid', style: {} },
  { value: 'Plain', zh: '朴素', en: 'Plain', style: { opacity: '0.8', filter: 'saturate(64%)' } },
  { value: 'Gray', zh: '灰白', en: 'Gray', style: { opacity: '0.7', filter: 'grayscale(72%)' } },
  { value: 'None', zh: '隐藏', en: 'None', style: {} },
]

export const appearanceChoices: readonly SettingChoice[] = [
  { value: 'auto', zh: '系统自动', en: 'System appearance' },
  { value: 'dark', zh: '夜间模式', en: 'Dark' },
  { value: 'light', zh: '日间模式', en: 'Light' },
]

export const languageChoices: readonly SettingChoice<Settings['locale']>[] = [
  { value: 'auto', zh: '跟随系统', en: 'System language' },
  { value: 'zh-CN', zh: '简体中文', en: '简体中文' },
  { value: 'en', zh: 'English', en: 'English' },
]

export const catalogSourceChoices: readonly SettingChoice<Settings['catalogSource']>[] = [
  { value: 'global', zh: '默认', en: 'Default' },
  { value: 'custom', zh: '自定义', en: 'Custom' },
]

const defaults: Settings = {
  theme: 'MoonWhite',
  iconStyle: 'Plain',
  siteStyle: 'auto',
  catalogSource: 'global',
  defaultProvider: 'chatgpt',
  locale: 'auto',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function findChoice<T extends SettingChoice>(options: readonly T[], value: unknown): T | undefined {
  return options.find(option => option.value === value)
}

export function settingChoice<T extends SettingChoice>(options: readonly T[], value: string): T {
  const selected = findChoice(options, value)
  if (!selected)
    throw new Error(`Unknown settings option: ${value}`)
  return selected
}

export function normalizeSettings(raw?: unknown): Settings {
  if (!isRecord(raw))
    return { ...defaults }

  return {
    theme: findChoice(themeChoices, raw.theme)?.value ?? defaults.theme,
    iconStyle: findChoice(iconChoices, raw.iconStyle)?.value ?? defaults.iconStyle,
    siteStyle: findChoice(appearanceChoices, raw.siteStyle)?.value ?? defaults.siteStyle,
    catalogSource: findChoice(catalogSourceChoices, raw.catalogSource)?.value ?? defaults.catalogSource,
    defaultProvider: providers.find(provider => provider === raw.defaultProvider) ?? defaults.defaultProvider,
    locale: findChoice(languageChoices, raw.locale)?.value ?? defaults.locale,
  }
}

export function readSyncSettings(value: unknown): Settings {
  const settings = normalizeSettings(value)
  if (!isRecord(value) || Object.entries(settings).some(([key, expected]) => value[key] !== expected))
    throw new Error('Invalid settings in sync snapshot')
  return settings
}

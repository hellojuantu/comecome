import type { SettingItem, Theme } from '@/types'

export type ThemeSetting = SettingItem<Theme>

export const themeList: ThemeSetting[] = [
  {
    name: '月白',
    enName: 'MoonWhite',
    value: {
      primaryC: '#5e5e5e',
      primaryLightC: '#777777',
      siteHoverC: '#94949430',
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
  {
    name: '初春',
    enName: 'EarlySpring',
    value: {
      primaryC: '#0d9488',
      primaryLightC: '#37a399',
      siteHoverC: '#37a39922', // primaryLightC + 22
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
  {
    name: '瀚海',
    enName: 'VastOcean',
    value: {
      primaryC: '#146C94',
      primaryLightC: '#1a8dc2',
      siteHoverC: '#1a8dc222',
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
  {
    name: '大漠',
    enName: 'EndlessDesert',
    value: {
      primaryC: '#bc6c25',
      primaryLightC: '#d47a2a',
      siteHoverC: '#d47a2a22',
      bgC: '#f3f4f6',
      mainBgC: '#f3f4f6',
    },
  },
]

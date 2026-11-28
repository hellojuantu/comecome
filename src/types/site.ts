export interface Site {
  id: number
  name: string
  enName?: string
  url: string
  tags?: string[]
  favicon?: string
  bgColor?: string
  region?: 'mainland' | 'global'
}
export interface Group {
  id: number
  name: string
  enName?: string
  siteList: Site[]
}
export interface Category {
  id: number
  name: string
  enName?: string
  groupList: Group[]
}

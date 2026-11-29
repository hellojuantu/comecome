export interface Site {
  id: number
  name: string
  enName?: string
  url: string
  tags?: string[]
  favicon?: string
  bgColor?: string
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

export interface ModelBookmark {
  id: number
  title: string
  url: string
}

export interface ModelSuggestion {
  group: string
  title?: string
  tags?: string[]
}

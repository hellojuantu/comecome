import type { Settings } from '../types/setting'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, fallback: string): string {
  return (typeof value === 'string' && value.length > 0) ? value : fallback
}

export function isLegacyCatalogSettings(cached: unknown): boolean {
  if (!isRecord(cached) || 'catalogSource' in cached)
    return false
  const { theme, search, iconStyle, siteStyle } = cached
  return [theme, search, iconStyle, siteStyle].every(value => typeof value === 'string' && value.length > 0)
}

export function mergeSettings(factory: Settings, cached: unknown): Settings {
  if (!isRecord(cached))
    return { ...factory }

  const { locale, openInNewTab, autocomplete, showBanner } = cached
  const catalogSource = cached.catalogSource === 'all' ? 'custom' : cached.catalogSource
  return {
    theme: text(cached.theme, factory.theme),
    search: text(cached.search, factory.search),
    iconStyle: text(cached.iconStyle, factory.iconStyle),
    siteStyle: text(cached.siteStyle, factory.siteStyle),
    catalogSource: (catalogSource === 'custom' || catalogSource === 'global' || catalogSource === 'mainland' || catalogSource === 'language')
      ? catalogSource
      : factory.catalogSource,
    locale: (locale === 'auto' || locale === 'en' || locale === 'zh-CN') ? locale : factory.locale,
    autocomplete: typeof autocomplete === 'boolean' ? autocomplete : factory.autocomplete,
    openInNewTab: typeof openInNewTab === 'boolean' ? openInNewTab : factory.openInNewTab,
    showBanner: typeof showBanner === 'boolean' ? showBanner : factory.showBanner,
  }
}

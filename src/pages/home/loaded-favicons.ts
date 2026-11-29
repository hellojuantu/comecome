import type { InjectionKey } from 'vue'
import type { Site } from '@/types'

export const loadedFaviconsKey: InjectionKey<WeakMap<Site, HTMLImageElement>> = Symbol('loaded grid favicons')

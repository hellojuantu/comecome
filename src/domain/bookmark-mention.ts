interface MentionRange {
  start: number
  end: number
}

interface BookmarkReference {
  label: string
  url: string
}

export type BookmarkMention = MentionRange & BookmarkReference

const mentionCharacter = /[^\s@()[\]{}（）【】<>,;:!?，。；：！？]/u
const mentionBoundary = /[\s([{（【]/u

export function bookmarkMentionAt(value: string, cursor: number, mentions: readonly BookmarkMention[]) {
  if (mentions.some(mention => cursor > mention.start && cursor <= mention.end))
    return

  let start = cursor
  while (mentionCharacter.test(value.charAt(start - 1)))
    start--
  if (value.charAt(start - 1) !== '@' || (start > 1 && !mentionBoundary.test(value.charAt(start - 2))))
    return

  let end = cursor
  while (mentionCharacter.test(value.charAt(end)))
    end++
  return { start: start - 1, end, term: value.slice(start, cursor) }
}

export function insertBookmarkMention(value: string, range: MentionRange, reference: BookmarkReference) {
  const label = reference.label.trim().replace(/\s+/gu, ' ')
  const text = `@${label}`
  const suffix = value.slice(range.end)
  const separator = /^[\s,.;:!?)\]}，。；：！？）】]/u.test(suffix) ? '' : ' '
  const end = range.start + text.length
  return {
    value: value.slice(0, range.start) + text + separator + suffix,
    mention: { start: range.start, end, label, url: reference.url },
    cursor: end + ((separator || suffix.startsWith(' ')) ? 1 : 0),
  }
}

export function retainBookmarkMentions(
  previous: string,
  next: string,
  mentions: readonly BookmarkMention[],
  editAt?: number,
): BookmarkMention[] {
  if (!mentions.length)
    return []

  let start = 0
  const length = Math.min(previous.length, next.length, editAt ?? Number.POSITIVE_INFINITY)
  while (start < length && previous[start] === next[start])
    start++

  let oldEnd = previous.length
  let newEnd = next.length
  while (oldEnd > start && newEnd > start && previous[oldEnd - 1] === next[newEnd - 1]) {
    oldEnd--
    newEnd--
  }

  return mentions.flatMap((mention) => {
    if (mention.end <= start)
      return [mention]
    if (mention.start < oldEnd)
      return []
    const offset = newEnd - oldEnd
    return [{ ...mention, start: mention.start + offset, end: mention.end + offset }]
  })
}

export function expandBookmarkMentions(value: string, mentions: readonly BookmarkMention[]): string {
  return mentions.reduceRight((draft, mention) => {
    if (value.slice(mention.start, mention.end) !== `@${mention.label}`)
      return draft
    const label = mention.label.replace(/[\\[\]*_~<>`]/g, '\\$&')
    const url = new URL(mention.url).href.replace(/\(/g, '%28').replace(/\)/g, '%29')
    return `${draft.slice(0, mention.start)}[${label}](${url})${draft.slice(mention.end)}`
  }, value)
}

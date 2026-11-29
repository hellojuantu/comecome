export function confirmUserAction(prompt: string): boolean {
  // eslint-disable-next-line no-alert -- Require an explicit browser confirmation before a destructive action.
  return window.confirm(prompt)
}

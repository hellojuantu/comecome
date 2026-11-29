# C2Tab engineering rules

| Rule | Enforcement |
| --- | --- |
| Read and write saved state through the site or settings store. Use `tests/browser/support/browser-state.mjs` to prepare browser test data. | `npm run lint` restricts IndexedDB to its app and test owners and rejects `localStorage` in both. |
| Decode model suggestion text and tags with `src/domain/model-bookmark.ts` in both the companion and the browser. | `npm run check:browser` compares both decoders at the exact limits and above them. |
| Start temporary HTTP servers with `tests/support/http-server.mjs`. | `npm run lint` checks server imports. `npm run check:companion` verifies shutdown with a live connection. |
| Use `AppSelect.vue` for dropdowns. Keep the native touch target and keyboard focus treatment. | `npm run check:architecture` checks dropdown ownership. `npm run check:browser` verifies touch sizing, focus, and keyboard operation. |
| Keep the home banner, current-tab navigation, and plain-text Google autocomplete fixed. | `npm run check:architecture` checks the normalized preferences. `npm run check:browser` exercises the behavior with old settings values and checks the Preferences screen. |
| Clear lint warnings. Keep native destructive confirmations in `src/utils/confirm-user-action.ts`. | `npm run lint` fails on warnings in the worktree and in CI. ESLint's `no-alert` rule flags direct calls elsewhere. |
| Keep screenshots embedded in the README current with the rendered UI. Regenerate them with `npm run screenshots:update`. | `npm run check:screenshots` renders the documented pages in pinned Chromium and compares the resulting images in CI. |
| Keep Drive bookmark and preference reconciliation in the domain merge. | `npm run check:architecture` checks simultaneous edits, moves and deletes. Browser tests check conditional uploads and recovery after a lost response. |
| Share bookmark commands and schemas across browser WebMCP and companion stdio. | `npm run check:companion` compares the public stdio tool schemas with the shared definitions and exercises revision-checked edits. |
| Keep Preferences rows to labels and controls. Show one Drive sync action and confirm disconnect. Use an icon for every home sync state, with status on hover and an accessible name. | Browser checks cover the connected and paused actions, the absence of a description under the setting, narrow-screen layout, and cancelling or accepting disconnect. |
| On touch screens, keep preference dropdowns and backup/AI actions at a 36px visible height with at least a 44px tap target. Share the surface style in MainSetting.vue. | The touch preferences test in `tests/browser/settings-select-width.spec.mjs` checks the visible height and both edges of each target in Chromium and WebKit CI. |
| Keep the domain, shared types, companion and Pages Functions independent of the browser UI framework. | `npm run check:architecture` checks module imports, runtime boundaries and cycles. Run `node scripts/check-imports.mjs --dot` to export the checked graph. |

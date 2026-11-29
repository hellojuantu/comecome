# Architecture progress

The initial refactor used branch `arch/entropy` in the isolated worktree `/Users/juantu/comecome-entropy`. This record follows the changes in the order they landed. The [architecture map](map.md) describes the current implementation.

## Initial refactor

- Removed the favicon host with the expired certificate and limited the page width to the viewport.
- Removed unused screen breakpoints, the unused Qiuwen Baike search adapter, and a random number function that only refreshed the group list.
- Switched category selection to a standard `click` event and gave list refreshes an incrementing key.
- Reviewed five search suggestion parsers and kept them separate because each provider returns different data.
- Moved the group and site edit indexes out of the site store and into the dialog. Centralized tree additions, updates, and deletions in `src/domain/site-tree.ts`.
- Matched the desktop bookmark grid to measurements from 0x3. The grid was 1050 pixels wide with six 158-pixel columns. Icons were 20 pixels wide, and text used a 16-pixel font. Each 36-pixel row had a 16-pixel gap below it, placing row starts 52 pixels apart.
- Assigned edit form fields directly for each target and removed the helper that copied fields by matching keys.
- Kept the homepage child route for `/setting` and removed the separate settings page.
- Made `src/domain/preset.ts` the only source of factory data copies. Merging settings left the original JSON intact.
- Moved ID generation for categories, groups, and sites into the site tree. Updating a name alone preserved the link.
- Shared a JSON parser between the site and settings caches. Invalid cache data reverted to factory defaults.
- Read settings navigation state from the settings store and removed route comparisons against `/setting` from individual pages.
- Kept search destination URLs in `searchList` and removed unused `target()` methods and shortcut fields from the adapters.
- Kept action result messages and removed unused providers for the loading bar, dialogs, and notifications.
- Removed the `TheDoc` wrapper and retained the narrow-screen class on the homepage.
- Made `toggleSiteStyle` the only writer of `isDark` and corrected the old misspelling.
- Moved the 640-pixel drag delay breakpoint into the drag handler and removed `composables/app.ts`.
- Renamed the Pinia settings store to `setting` and made its lookup tables private.
- Removed commented-out startup code, search logs, and obsolete group styles.
- Added dependency checks to `scripts/check-imports.mjs` for the types, domain modules, utilities, stores, composables, and pages.
- Added architecture checks and a production build to GitHub Actions. The local `npm run build` passed.
- Corrected the misspelled `resposnse` parameter in search callbacks and the name of the function that closed suggestions.
- Kept only hours and minutes in the homepage clock. Removed the unused `solarlunar-es`, `default-passive-events`, and `uuid` dependencies.
- Limited colored group headings to the settings page, where they marked editable groups.
- Removed the unused Vue JSX plugin and `less` from the build.
- Moved the background color calculation for letter icons into the icon resolver and removed `utils/commons.ts`.
- Removed unused JSX and directive transformers, the `btn` shortcut, and the multiline truncation rule from UnoCSS. Dropped the unused direct dependency on `@iconify/utils`.
- Limited the pre-commit hook to the architecture checks. Removed the `lint-staged` configuration that would have run `eslint --fix` across the repository.
- Added architecture checks for page width and icon sources. The container must have both `w-1240` and `max-w-full`.

## Navigation and catalog data

- Compared the 0x3 homepage, catalog editor, settings, and mobile layout with C2Tab. Also reviewed search and customization in Bonjourr, nightTab, Tabliss, and Raindrop. See the [product comparison](navigation-study.md).
- Selected 210 sites for the factory catalog and retained the original 90 addresses and IDs. The mainland China and international views each had 24 groups and 144 sites. The homepage had three categories, Everyday, Development, and Design. Each initially showed six groups of six sites. AI was the first Everyday group.
- Shared the catalog template between the homepage and editor. The editor loaded its drag components and dialogs on demand. Preferences and bookmarks had separate drafts and Save actions. At this stage the editor filtered bookmarks using the same source as the homepage.
- Used one site tree decoder for the browser cache and JSON backups. Invalid data reverted to the factory catalog. Valid empty catalogs and older relative icon paths remained readable. Imports and cloud restores asked for confirmation before replacing data.
- Derived the theme, color mode, and language from saved preferences. Removed per-route theme refreshes and forced catalog redraws.
- Added architecture checks for duplicate catalog entries, regional views, merges of full groups, legacy values, and cache formats. GitHub Actions used Node 22 to run the TypeScript behavior checks.
- Verified dragging in Chrome for categories, groups, bookmarks within a group, and bookmarks between groups. Reloading before saving discarded the draft. Reloading after saving preserved the order. At this stage, editing one regional catalog preserved the other in the same user profile.
- Verified that the first screen in each language showed 36 built-in icons from a 48,618-byte local icon atlas. Offline checks found a local icon for each of the 208 domains in the factory catalog.

## Earlier catalog sources

- Made the display language the default catalog source. The International, Mainland China, and Custom choices each switch the entire catalog. Choosing Custom for the first time starts from the visible catalog. Editing or restoring a backup can update an existing custom catalog.
- Preserved the `cache` storage key and migrated the previous **All sites** option to **Custom**. Backups can restore the custom catalog and the preferred source independently.
- Moved the GitHub link to the **About** tab at the top of settings.

## Dependency installation

- Standardized development and CI on npm and `package-lock.json`. After removing the old pnpm lockfile and pnpm-specific configuration, a clean install, architecture checks, and a production build all passed.

## Page spacing

- Removed the `4px` root font-size override. The bookmark dialog uses `0.5rem` spacing for inputs and `0.75rem` for buttons. With the default browser font size, these measure 8 and 12 pixels respectively.

## Earlier settings changes

- An earlier settings design had separate drafts and a shared Save action. Preferences now save each selection, and the editor commits confirmed changes.
- Touch dragging remains available on editor handles without selecting their labels. Bookmark dialog inputs use at least 16px on touch devices. The page still allows user zoom.
- An existing valid catalog without a source setting keeps its historical behavior on upgrade. Explicitly configured sources take precedence. Catalogs no longer merge groups based on names, IDs, or URL overlap.
- Bookmark URL and icon validation was shared between the editor and backup reads. Version 2 is the current public JSON format.
- The search picker shows packaged icons or an initial. Validated settings no longer silently pick the first registry entry. The [product comparison](navigation-study.md) records the browser checks and public homepage samples.

## C2Tab launcher and workspace tools

- Evaluated launcher destinations and kept ChatGPT, Claude, Perplexity and Google in the selector. The homepage uses one international catalog.
- Added bookmark import and review. The optional loopback server can connect the organizer to Ollama or a configured OpenAI-compatible service.
- Removed the old catalog migration and prerelease backup formats.
- Added concurrency checks after browser review found that a stale editor could overwrite a record saved in another tab. Model requests also verify that the service still uses the provider shown before submission.
- Grouped bookmark review changes by action so large imports and organization proposals start with the number of changes in each group. Aligned navigation, forms, and action placement across the tool pages.
- Compared the prototype with browser tab groups, import flows and saved instructions. Moved import and duplicate review into bookmark settings and removed the workspace and prompt pages.
- Migrated all dropdowns to one native component and added a source check for new private dropdowns. Browser screenshots verify that changing the destination repaints its icon in WebKit.
- Added one bookmark ID allocator for the editor, import and organization. Catalog edits preserve existing tags.
- Serialized preference and catalog writes, including backup restore, and tested concurrent edits and failed writes.
- Verified the production build in Chromium and WebKit at desktop and handset widths. Chromium covered the touch drag fixture.
- Refreshed PostCSS and its supporting dependencies in the npm lockfile. The production dependency audit reported two remaining Vue-related entries. The task list records the build failure from updating Vue in isolation.

## Compiler and editor boundaries

- Removed the extra Vue macro plugin and updated Vue. A clean npm install and production build passed. The production dependency audit reported no remaining entries.
- Made imports of app components, stores, and composables explicit. The dependency check now reads TypeScript imports and Vue blocks. Its tests cover out-of-tree imports, cycles, preset ownership, and dropdown ownership.
- Made the browser preview and the companion use the same model-input redaction rule. Verified the request body with an in-memory model transport.
- Bound the bookmark editor's draft and save to the same opened session. Browser checks cover saves waiting for a lock, the browser history, and Quick saves arriving in the same tab.
- Moved Restore defaults to the left of the preferences action bar. Browser tests covered compact layouts, palette changes and reset confirmation.
- Replaced the header and favicon with a shared two-tab SVG and checked it at header and tab sizes.
- Replaced the launcher source shortcuts with editable bookmark references. The browser attaches the URL chosen from the local catalog when the user submits a question to an AI destination.
- Let narrow settings sections stack their dropdown labels above full-width controls. The browser test measures native option text at six viewport widths.

## Shared companion contract

- Moved local HTTP paths, model provider names, and the model confirmation header to a shared contract. The browser's batch selector and model endpoint use the same item limit. The HTTP test rejects 51 distinct bookmarks before calling the model.

## Architecture checks by behavior

- Checked Vite project-root imports through the same boundaries as relative imports. The fixtures cover preset access, cycles, and source imports with resource queries.
- Moved stored JSON and settings route ownership checks to the parser. Removed the list of retired symbol names and checks for exact CSS classes.
- Measured rendered width and drove bookmark dragging on both sides of the 640px breakpoint. The checks rejected changed width and breakpoint in a separate build.
- Fixed the order of attributes on bookmark icons after WebKit sent a referrer. Added a real HTTP receiver test to Chromium and a scoped WebKit CI check.

## Explicit build dependencies and routes

- Removed framework-function, component and route generation plugins. Unknown URLs use the home redirect.
- Updated to Vite 6 and compatible Vue and UnoCSS plugins. The browser bundle shares one Vue runtime with the drag and drop adapter. Development and preview keep the same local port.
- Declared Naive UI as a runtime dependency. Verified the npm registry files against their existing integrity hashes and installed from an empty cache. The full npm audit found no advisories after the change.
- Added Vue and TypeScript checking to CI. It verifies the asynchronous catalog actions and the buffer type passed to Web Crypto. In a separate test copy, the check caught an unknown template variable.

## Browser and companion boundaries

- Added production companion files to the dependency graph. It checks imports of browser stores and test files from the companion, and prohibits imports of Node built-ins from the browser.
- Moved HTML bookmark parsing to the browser page that calls it. The domain module still prepares changes from the same bookmark folder data.

## Lint toolchain

- Aligned UnoCSS and its ESLint integration. The former integration called the newer generator with an incompatible interface. The lockfile now resolves one ESLint version and one UnoCSS core version.
- Corrected the remaining formatting errors and added the full lint command to CI. The existing warnings for native confirmation dialogs remain visible.

## Preference ownership

- Removed the separate option lists, preset settings, and store-specific validation. The preferences editor, storage, reset action, and backup import now use the domain settings module. The settings check verifies that every listed choice is accepted and every default is listed.

## Companion response ownership

- Moved validation of model suggestions into the browser HTTP client. The local server validates the original provider response.
- Used one source for the model bookmark title and URL limits. The browser's eligibility check and the service's request decoder accept values at the limit. A value one character over the limit is refused before reaching the provider.

## Settings footer actions

- Compared the rendered Restore defaults button and Import & organize link at 320px and 1440px. The browser test checks typography, spacing, icon size and color, and hover color.
- Reproduced uneven label alignment and compressed icons at 320px with enlarged text. Restore, Import & organize, and settings back links now share one component that preserves the icon dimensions and aligns wrapped labels to the start.
- Removed native button appearance from the shared action and gave Restore defaults a left-facing arrow. Restore now uses the same dialog component as bookmark editing. Browser checks verify that both confirmation buttons fit at 320px and 1440px, Cancel receives focus first, and Escape returns focus to the trigger.

## Saved browser state

- Moved storage reads, write locks, revision checks, and rollback to the saved state store. The site store owns editor drafts and active categories. The settings store exposes preferences, appearance, locale, and route state.
- Reproduced a queued preference save recreating the custom catalog after Restore defaults. The save now uses the catalog source read under the write locks. The two-tab regression checks that the theme changes and the restored catalog stays deleted.

## Import folder matching

- Reproduced duplicate additions after reordering same-name browser folders, including a literal `A › B` folder and a nested `A/B` folder. The import review reserves exact content matches before matching by occurrence. The browser regression reimports the reordered folders, then checks that a new bookmark goes into the intended existing group and preserves the other groups and their order.

## Bookmark editor selection

- Moved the selection after category deletion into the site store. The dialog requests the deletion and the site store selects the previous category or the first remaining category. The editor test covers deleting the last, middle, first, and only category.

## Backup errors and browser coverage

- JSON import reports a local write failure and lets the user retry. Export checks committed storage before offering a download.

## Quick Add dialog lifetime

- Moved the visibility, error, and saving state to the dialog session that owns each submission. A write can finish after navigating away. A new dialog remains editable even if the earlier write is still queued, and stays open when that write completes.

## Browser verification

- Share one browser test fixture that fails the next write to a selected storage key. The editor, import, preferences, and backup tests all use it to verify rollback and retry.
- CI runs the browser suite in Chromium and WebKit. The touch drag case uses the Chromium DevTools Protocol.
- Keep browser traces and failure context in the `browser-failure-details` artifact after a failed CI run. A local probe verified that a failed test retained its click and page snapshots, and a successful test discarded its trace.

## Catalog list identity

- Reproduced an extra rendered link after switching between groups with repeated IDs. Each list now keys rows by record object in both display and drag editing, preserving the stored IDs and order.

## Model request batching

- Shared the 512 KiB request limit between the browser and the companion. The range picker uses the bytes that redacted bookmarks take after JSON escaping and UTF-8 encoding. It keeps the catalog order and sends only the range the user confirms.
- Covered the exact limit and a one-byte overflow in the domain check and the companion's loopback HTTP test. Browser tests verify both selected request bodies, the range after duplicate removal, and the warning when the companion disables its model.

## Launcher event handling

- Use the existing VueUse core composable to dismiss launcher suggestions when the user clicks or taps outside the search area. Removed the VueUse components dependency. The mobile browser test uses an iPhone profile to exercise WebKit's synthesized click and covers dismissing and reopening suggestions with the same input.

## Restored bookmark destinations

- Reproduced a version 2 backup address that opened on the C2Tab origin from the grid and reached the intended host in an `@` reference. The grid and local search now open the same absolute address as the reference. The browser test restores the backup, exercises all three paths, renames the bookmark, and checks that the exported address still matches the original.

## Worktree verification

- Installed from the lockfile and checked lint, types, architecture, and the production build. All seven companion tests and all 107 Chromium tests passed. On Mini, 106 WebKit tests passed, and the Chromium-only CDP drag test skipped.

## Browser storage transactions

- The release check recorded two queued imports both reporting success in Ubuntu WebKit. A separate two-tab probe showed that callbacks holding the Web Lock can still see stale `localStorage` values.
- Moved the catalog and preferences into one IndexedDB record. Import and editor saves compare the expected revision inside the same transaction that writes the record. An aborted write preserves both fields.
- The browser tests queue two imports with and without a saved catalog, then check the sole winner from a third tab. A startup test aborts the initial read and retries from the error screen.

## Drive sync and browser bookmark tools

- Moved WebMCP bookmark search, position checks, ordered moves and input schemas into the bookmark tools domain module. Browser storage owns revision checks.
- Verified that two devices can save their first bookmarks offline and converge on one Quick saves folder with both links. Imported catalogs retain separate entries even if the source repeats a numeric ID.
- Reproduced a local theme change being undone after Drive accepted a write but its response was lost. A two-device browser test now keeps the later local revert and the other device’s appearance change. A separate delayed-request test verifies the original request can no longer overwrite the newer result.
- Removed per-field conflict dialogs and fallback merging of two hypothetical upload histories. Strict sync readers distinguish an empty catalog from an unreadable one. Browser regressions cover damaged local JSON and missing cloud preferences without an upload.

## Repository ownership review

| Change | Evidence and verification |
| --- | --- |
| Model group membership | The browser and companion each checked names, selected IDs and group coverage. Both now use the same domain rule. The HTTP decoder retains its allowance for additional response metadata. The provider adapter still rejects unexpected provider fields. Model preview, batching and application passed in Chromium. |
| Bookmark commands | Native Chromium WebMCP checks the published schemas and Unicode limits, including a 512-emoji title that an earlier validator rejected. |
| Manual backups | A damaged stored catalog could export as a missing one. Browser checks verify that unreadable data stops the download and that legal partial preferences and repeated IDs still round-trip. |
| Local edits and WebMCP | Quick Add could replace a damaged directory with one bookmark. A preference update could seed it with the built-in directory. WebMCP could report a successful read with an empty result. The saved-state store now preserves the original bytes in all three cases. Tests also exercise explicit recovery and unrelated healthy data. |
| Editor drag controls | Three list callers supplied the same sortable lifecycle and options. The editor now owns the renderer and delay. Tests verify category selection after a reorder, desktop and touch dragging, repeated IDs and keyboard entry. A network check found the sortable bundle loaded on first entry to the editor. |
| Worktree tests | A process already listening on port 4173 prevented a second checkout from testing its build. Independent invocations selected different ports and exercised their own preview servers. |
| Dependency checks | Before the change, fixtures with a Pages-to-store import, a framework import in a shared type, and a Pages import cycle passed the checker. The checker now rejects them. Peer review added coverage for Vue runtime subpackages and allowed type-only imports of local declaration files. The DOT output uses the checked imports directly. |

Code, state and public contracts were reviewed across browser components, domain models, stores, integrations, the companion and the edge function. The review retained separate error handling for an IndexedDB failure, a rejected model response and a failed conditional cloud write. They have different recovery actions. Documentation and static legal assets continue to use their existing rendering and browser checks.

The integrated worktree passed the build, type and lint checks, all 183 Chromium cases, 173 WebKit cases (10 platform-specific skips), both Pages Functions cases and all nine companion tests. The pinned screenshot checker matched both README images.

The settings row now owns connection and disconnection. The home cloud shows status on hover and offers Pause syncing, Resume syncing or Retry according to its state. At a 320px viewport the popover arrow was nearly five CSS pixels off center. Using the component’s built-in center alignment kept the arrow within one CSS pixel of the cloud icon in desktop and mobile tests.

The Drive fixture opens real connected and paused pages against separate synthetic accounts, with desktop and narrow viewport captures. After integrating the startup and mobile control fixes, Chromium passed 185 cases and WebKit passed 175 with ten platform-specific skips. The fixture also exercised recovery and both disconnect choices.

The two homepage launcher menus use the packaged icon for a known bookmark host and a local bookmark icon for other hosts. Opening either menu keeps private bookmark addresses local. Both interactive preview commands build the checkout in a temporary directory. The Drive preview exercises manual pause across reloads and recovery from a replaced file. The launcher preview captures both menus at desktop and mobile widths in light and dark mode.

The manual pause tests also hold an upload open in a second tab, change a preference locally while paused, and resume after Drive acknowledges the earlier upload. A separate case removes a bookmark in Drive while the paused browser adds one locally. Both changes survive the next sync.

## Retired integrations and unused UI code

Desktop MCP over stdio and its separate SQLite catalog were retired along with the catalog HTTP endpoint, database CLI options and client setup. Encrypted WebDAV transfers and their hidden settings entry were also removed. C2Tab now exposes its committed browser catalog through WebMCP on the shared tab. The optional loopback service supplies model-assisted organization. JSON import and export and Google Drive sync remain available in Preferences.

- Removed the obsolete five-result mode for ordinary launcher queries. The `@` picker still returns every matching eligible bookmark. The import route renders its panel directly, and browser-only module helpers stay private.
- Removed the unused Naive UI date-picker locale. Comparing production bundle module lists before and after the change showed that 14 modules stopped contributing code. The clock formats local hours and minutes, and Drive timestamps use the selected interface language.
- Removed three unreferenced SVG files (`cloud.svg`, `juejin.svg`, `moonset.svg`), the unused `flex-center` and `icon-btn` shortcuts, and the Scalpel preset. All 18 before-and-after screenshot pairs for Home, Preferences and Edit bookmarks matched pixel for pixel across three widths in Chromium and WebKit.
- Drive and launcher previews now start a static HTTP server against the local production build. The static preview contract checks the application shell, packaged assets and absence of the model API.

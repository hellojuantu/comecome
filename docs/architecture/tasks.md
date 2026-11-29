# Architecture backlog

## Completed

- Trace exports, commands and local edits to their committed IndexedDB reads. Distinguish a damaged value from a missing value before creating a file, returning a tool result or saving an edit.
- Keep suggested model group membership and published MCP input limits in their domain owners. Exercise both public transports, including supplementary Unicode characters.
- Move the sortable renderer and drag lifecycle into the editor. Preserve per-list rendering identity for repeated bookmark IDs.
- Include Pages Functions and declaration modules in the dependency checks. Export the same graph for review and allow separate worktrees to run browser suites on distinct ports.

- Share bookmark tool queries, edits and schemas between the browser and the companion. Each adapter still owns its authorization, storage and revision checks.
- Consolidate Drive reconciliation at the shared snapshot boundary and verify automatic merge, conditional writes and recovery across devices.

- Replaced the favicon host after its certificate expired and constrained the page width to the viewport.
- Removed unused breakpoints, the Qiuwen Baike search engine, and the random key generator. Added `npm run check:architecture`.
- Changed the edit form to populate its fields directly from the selected item. Removed the duplicate settings page so `/setting` resolves only to a child route of the home page.
- Restricted access to the factory preset. Callers receive copies. The architecture check rejects direct imports of `preset.json` outside the preset module.
- Moved ID generation for new categories, groups, and bookmarks into the site tree. Renaming a bookmark preserves its URL.
- Centralized JSON parsing for browser storage. Stores use the shared parser.
- Moved settings route detection into the settings store. Pages read its `isSetting` flag.
- Made `searchList` the single source for search URLs. Removed the unused `target()` methods and engine short codes.
- Kept the message provider and removed the unused loading bar, dialog, and notification providers.
- Moved the `TheDoc` wrapper into the home page and kept the narrow-screen `mobile-doc` class.
- Removed the unused `toggleDark` and `useSiteStyle` functions. Renamed the color mode function to `toggleSiteStyle`.
- Moved the 640px breakpoint into the drag handler and removed `composables/app.ts`.
- Renamed the Pinia settings store to `setting` and kept its option tables private.
- Removed commented-out startup code, search debug logs, and obsolete group styles.
- Added import checks that reject dependency cycles and imports that violate the layer boundaries.
- Added architecture checks and a production build to GitHub Actions. Development and CI use npm and the same `package-lock.json`.
- Fixed typos in the search callback and the function that dismisses search suggestions.
- Simplified the home clock to hours and minutes. Removed the unused `solarlunar-es`, `default-passive-events`, and `uuid` dependencies.
- Removed the unused Vue JSX plugin and `less`.
- Moved background color selection for letter icons into `favicon.ts` and removed `utils/commons.ts`.
- Removed unused UnoCSS shortcuts and the directive transformer. Dropped the direct dependency on `@iconify/utils`.
- Limited the pre-commit hook to architecture checks and removed `lint-staged`.
- Added regression checks for page width and favicon sources.
- Switched the bookmark editor dialog to `rem` spacing and left the root font size to the browser.
- Added browser checks to CI for six bookmark columns on desktop, three on mobile, bookmark contents and order after switching back to the custom catalog, and X as the first bookmark in the global Social group.
- Removed the extra Vue macro plugin and updated Vue. The build and production dependency audit passed.
- Replaced string inspection for imports and dropdowns with compiler parsing. The dependency check reads explicit first-party imports and rejects browser dependencies outside `src`.
- Extended the dependency graph to Vite project-root imports. Replaced source text checks with parser-based ownership checks and browser checks for the layout, drag delay, and favicon requests.
- Replaced the three import and route generation plugins with explicit imports and routes. Moved to Vite 6 with compatible plugins and verified the full npm audit and a clean install.
- Added strict Vue and TypeScript checking to CI. It covers the types at the Web Locks and Web Crypto boundaries.
- Verified the local companion's MCP protocol with the official Inspector CLI. The temporary catalog checks covered read-only tools, authorized writes, stale revisions, and persistent ordering.
- Added the companion to the dependency graph. Shared first-party imports go through domain and type modules. The bookmark HTML parser lives next to its browser caller.
- Consolidated preference choices, labels, defaults, and storage and backup validation in the domain settings module.
- Shared the contextual settings control, including wrapping and icon size at enlarged text sizes.
- Consolidated browser storage and lock ownership. The concurrent reset and theme save regression covers the custom catalog staying deleted.
- Reserve exact folder content matches when a browser export reorders folders with the same displayed name. Keep the existing catalog and backup formats.
- Assign render keys in `CatalogList.vue` so bookmarks with repeated numeric IDs remain distinct on the start page and in the editor. Preserve the existing storage and shared API formats.
- Use the shared model request limit to create ordered batches by UTF-8 JSON byte size. Keep the selected range usable after a catalog edit and require a separate send for each range.

## Reviewed and closed

- Keep one Drive sync file format. Previous development backups are outside the sync contract. An inactive local receipt cannot prevent the homepage opening. A confirmed cleanup of disposable cloud test data is a separate account action.

- The launcher runs suggestions locally and only opens a provider after submission.
- Skip a repository-wide `eslint --fix`. Existing lint findings include `==` comparisons alongside formatting issues, and a blanket rewrite could change behavior.
- Keep the gray background on group headings in the editor. On the home page, the headings use plain text, as on 0x3.

## Navigation changes completed

- Separated the preferences and bookmark editor routes. The home page loads settings and editor components on demand.
- Added catalog selection by display language, separate storage for the custom catalog, and an option to hide the home banner.
- Shared the site tree decoder between legacy browser data and backups, derived theme state from saved preferences, and verified the build on Node.js 22.

## UI fixture review

A fixture earns a place here when a reviewer needs to interact with a state that is difficult to reach on demand. Each fixture uses synthetic inputs and the production component. The browser suites keep the assertions.

| Priority | State a reviewer can inspect | Interaction and existing evidence |
| --- | --- | --- |
| Available | Drive connected, paused and disconnect confirmation | Run `npm run preview:drive` for isolated healthy and paused sessions. Check icon hover, arrow alignment, Pause syncing, Resume syncing, and both confirmation choices at desktop and mobile sizes. See [Drive preview](../drive-preview.md). |
| Next | Bookmark HTML import with duplicate links, nested folders and a stale preview | Check the proposed changes, cancel once, then change the catalog in a second tab before applying. `bookmark-toolkit.spec.mjs` covers each outcome. |
| Next | Model organization before sending and before applying suggestions | Switch a batch across the 50-item boundary, inspect what will be sent, and review a simulated response that moves, renames and tags a bookmark. `bookmark-toolkit.spec.mjs` also covers a provider change between preview and send. |
| Available | Command and bookmark suggestions on the homepage | Run `npm run preview:launcher -- --dark --narrow` to open both menus with synthetic browser state. Enter `@`, navigate past the visible rows, select a bookmark, then try an unmatched query. `bookmark-mention-picker.spec.mjs` covers scrolling, keyboard selection and the empty result. |
| Keep in the test suite | Aborted IndexedDB writes, conditional Drive uploads, SQLite revision conflicts and OAuth callbacks | Their important outcomes are the persisted bytes, revision or request count. Browser and API tests assert those outcomes directly. |

## Open work

- Review how to match ambiguous same-name folders after all their contents change if users encounter the case. Browser export files can omit a stable folder ID, even for identical paths.
- Observe how often users resume work across AI chats and other websites. If reopening several links and a next step is a repeated task, test a small prototype against saved browser tab groups.
- Check the system picker and long-press bookmark drag on physical iOS hardware before changing native interaction assumptions. WebKit browser tests cover layout, the displayed icon, and taps in emulated viewports.
- Verify additional graphical clients for the optional desktop MCP integration. Claude Code connected and ran a search over MCP with a local fixture. Cursor registered the server in a temporary profile, and its isolated desktop launch stopped during GPU initialization.

# C2Tab architecture map

Cloudflare Pages serves the Vue app and the static legal pages. The browser stores bookmarks and preferences in IndexedDB and can expose bookmark tools through WebMCP. Google Drive sync reads and writes a private app-data file. The Pages Function handles OAuth for deployments that enable offline access.

## Entry points

`index.html` loads `src/main.ts`. The entry point loads saved state before mounting the app with Pinia and Vue Router. The routes share the home view, which chooses the active panel through the settings store.

| Route | View |
| --- | --- |
| `/` | Launcher, current bookmark catalog, and daily bookmark |
| `/setting` | Preferences, Google Drive sync, JSON backup, and the AI personalization prompt |
| `/setting/bookmarks` | Bookmark editor with editing and drag actions |
| `/setting/bookmarks/import` | HTML import and duplicate review, reached through **Import & organize** |
| `/setting/about` | Project information and source link |

Preferences save each selection as a field update. The bookmark editor commits confirmed edits and finished drag operations. The **Restore defaults** action confirms before restoring the built-in bookmarks and default preferences.

The four legal pages have their own HTML entries in Vite. The English privacy and terms pages use `public/legal-legacy.js` to route existing `#zh` links to the Chinese translations. The browser legal-page tests exercise those links.

```mermaid
flowchart TD
    App["main.ts and App.vue"] --> Home["Router and home view"]
    App --> WebMCP["useBookmarkTools.ts"]
    Home --> Site["Site and setting stores"]
    WebMCP --> Site
    WebMCP --> Commands["Bookmark command schemas and operations"]
    Site --> Saved["Saved-state store"]
    Site --> Domain["Catalog and preference rules"]
    Saved --> IndexedDB["IndexedDB transaction"]
    Saved --> Domain
    Home --> DriveStore["Drive sync store"]
    DriveStore --> Saved
    DriveStore --> Merge["Three-way merge"]
    DriveStore --> Client["Drive API and OAuth client"]
    Client --> Drive["Google Drive app-data file"]
    Client --> Pages["Pages OAuth Function"]
    Pages --> Google["Google OAuth"]
```

## Production modules

Frontend paths in the table start at `src/`. The Pages Function and UnoCSS configuration paths start at the repository root.

| Module | Responsibility |
| --- | --- |
| `pages/home/index.vue` and `pages/home/components/` | Render launcher, catalog, settings, and review panels. The editor supplies the drag renderer, while `CatalogList.vue` owns render keys for both the editor and homepage. |
| `stores/site.ts` | Selects the visible catalog, tracks the current category and editor draft, and sends edits to saved state. |
| `stores/setting.ts` | Resolves locale, appearance choices, settings routes, and drag state from the browser and saved preferences. |
| `stores/modal.ts` | Tracks the current edit target, form, validation state, and save operation. |
| `stores/saved-state.ts` | Owns the committed snapshot, checks catalog revisions, and applies changes to the latest record. |
| `stores/browser-state.ts` | Reads and writes the IndexedDB record and owns transaction boundaries. |
| `domain/preset.ts` and `domain/settings.ts` | Supply the built-in catalog, daily picks, preference choices, defaults, and validation. |
| `domain/site-tree.ts` and `domain/catalog.ts` | Validate and edit the bookmark tree and define catalog display limits. |
| `domain/backup.ts` and `domain/stored-json.ts` | Decode backup files and browser storage. Manual JSON and Drive share validation rules where their formats agree. |
| `stores/drive-backup.ts` and `utils/google-drive.ts` | The store schedules sync and tracks the linked file. The client handles authorization, file reads, metadata, and conditional writes. |
| `domain/sync-merge.ts` and `domain/sync-order.ts` | Merge independent edits from local and Drive snapshots against their agreed base. Drive wins when both devices change the same field to different values. |
| `functions/api/drive/[action].js` | Validates OAuth callback state, exchanges the authorization code, refreshes tokens, and ends the browser's authorization session. |
| `domain/search-launcher.ts`, `domain/bookmark-search.ts`, and `domain/bookmark-mention.ts` | Parse launcher commands, build destination URLs, and manage the local search and selected ranges for `@` references. |
| `pages/home/bookmark-import.ts` and `domain/bookmark-review.ts` | Parse browser bookmark HTML and prepare import and duplicate-removal previews. |
| `composables/useBookmarkTools.ts` and `domain/bookmark-tools.ts` | Register browser bookmark tools, validate requests, and apply revision-checked catalog operations. |
| `utils/favicon.ts` and `utils/bundled-favicons.js` | Resolve bookmark icon candidates, map bundled assets to hosts, and choose initial colors when image loading fails. |
| `components/AppProvider/`, `styles/`, and `uno.config.ts` | Apply locale and theme variables, define shared layout and controls, and configure UnoCSS utilities. |

`scripts/check-imports.mjs` checks layer boundaries and cycles by reading TypeScript and Vue imports, including imports relative to the Vite project root. Types only depend on types. Domain and utility modules stay independent of the browser framework. Pages Functions can import their own modules and shared domain or types. Production modules cannot import Node built-ins. The checker also enforces ownership of the preset catalog, dropdown controls, stored JSON decoding, and settings route decisions.

Run `node scripts/check-imports.mjs --dot > dependencies.dot` to regenerate the production import graph for `src/` and `functions/`, including type imports.

## Saved state and contracts

| State | Owner | Contract |
| --- | --- | --- |
| Default catalog and daily picks | `src/preset.json` and `domain/preset.ts` | The site store gets a fresh catalog copy. The selected daily bookmark changes at local midnight. |
| Bookmark catalog | Saved-state store and IndexedDB | The homepage and WebMCP use the saved catalog when present, including an empty catalog. Otherwise they use the built-in catalog. Quick Add reads the latest committed data. The editor and WebMCP use revision checks to avoid overwriting newer changes. |
| Preferences | Saved-state store and the same IndexedDB record | A selection merges into the latest preferences. The route, active category, edit target, and launcher input belong to the current page session. |
| Manual backup | Version 2 JSON with `version`, `data`, and `settings` | Export validates a committed record. `data` is null when no catalog has been saved. Restore replaces the catalog and preferences after confirmation. |
| Drive sync snapshot | A private Drive app-data file and a local receipt | The browser saves the agreed file ID, ETag, and content for the next three-way merge. A pending upload survives reload. An opaque write ID lets the browser identify an accepted upload whose response was lost. One IndexedDB transaction advances the receipt and applies accepted bookmarks and preferences. |
| Drive pause | The browser's saved Drive state | A manual pause applies across tabs and retains the connection, pending write, and merge base. A missing or replaced file also pauses sync and keeps the local data. Resume or retry is available from the cloud control. Preferences handles disconnect. |

See [architecture decisions](decisions.md) for reasons behind these contracts and [Google Drive sync](../google-drive-backup.md) for deployment settings and authorization flows.

## External services

The launcher sends text to the selected destination on submission. Selecting an `@` result adds a bookmark reference to the local draft. The selected AI receives the links when the user submits. Google supplies ordinary autocomplete in a sandboxed iframe.

The home grid tries a supplied bookmark icon, a bundled asset, then 0x3 and Google's favicon service. Its requests omit the referrer. When the candidates fail, the link shows its initial. Browser tests inspect the request received by a real HTTP server. The `@` menu reuses the image already loaded by a mounted grid bookmark. When that image is unavailable, it uses a bundled icon or a bookmark glyph. Opening or filtering the menu sends no remote icon requests.

The browser calls Drive directly for file content. The Pages Function handles offline authorization with deployment bindings for the OAuth credentials and cookie encryption key. Its tests use a synthetic authorization session. UI components report storage and network errors and offer retry where supported. Startup has its own error page for a failed IndexedDB read.

## Build and verification

Use Node 22.18 or a later 22.x release and `npm ci` to install the lockfile dependencies. `npm run dev` starts Vite, and `npm run build` writes the production site into `dist/`. Node 20.20.2 reported `ERR_UNKNOWN_FILE_EXTENSION` for `scripts/check-site-tree.mjs` during the toolchain upgrade. Node 22.23.3 passed that check, and Node 22.18.0 enables type stripping by default. [Node.js 22 TypeScript documentation](https://nodejs.org/docs/latest-v22.x/api/typescript.html#type-stripping)

Pre-commit and GitHub Actions run `npm run check:architecture`. CI also runs lint, Vue type checks, the production build, the Drive Function tests, `npm run check:static-site`, and browser coverage in Chromium and WebKit. The suites cover mobile layout, bookmark editing and import, state and backup restore, and appearance. Chromium runs the long-press drag test through the Chrome DevTools Protocol.

The launcher and Drive fixtures use the test HTTP helper to serve temporary production builds. The static-site checks cover the app shell, packaged assets, unmatched routes, and server shutdown. `C2TAB_TEST_PORT` lets separate worktrees run browser tests in parallel. `npm run check:screenshots` verifies README images in a pinned Chromium container.

Keep independent commits on the work branch for review and squash the pull request into `main`. See [progress](progress.md) for the change and verification history and [tasks](tasks.md) for pending decisions.

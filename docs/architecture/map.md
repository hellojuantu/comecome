# C2Tab architecture map

Cloudflare Pages serves the Vue app and a separate Drive authorization function. The browser stores bookmarks and preferences. A separate local companion can connect to a model or share a catalog with a desktop agent.

## Entry points and dependencies

`index.html` loads `src/main.ts`, which registers Pinia and Vue Router. The main routes share the home page component. The settings store derives the active view from the route name.

| Route | View |
| --- | --- |
| `/` | Search and the selected bookmark catalog |
| `/setting` | Preferences, catalog source, and backups |
| `/setting/bookmarks` | Bookmark editor with import and duplicate review in its action bar |
| `/setting/about` | Project description and source link |
| `/setting/bookmarks/import` | Browser bookmark import and duplicate review |
| `/setting/connections` | Redirect to Preferences |

Preferences save each selection immediately. The bookmark editor saves confirmed changes and drag-and-drop reordering. `SettingsContextAction.vue` renders **Restore defaults**, **Import & organize**, and the back links in settings subpages. **Restore defaults** asks for confirmation before clearing the custom catalog and resetting preferences.

Preferences includes the AI personalization prompt. Bookmark import links back to the bookmark editor.

```mermaid
flowchart TD
    App["main.ts and App.vue"] --> Router["router/index.ts"]
    Router --> Home["pages/home"]
    Home --> Composables["composables"]
    Home --> Stores["stores"]
    Home --> Domain["domain"]
    Home --> Integrations["utils"]
    Composables --> Stores
    Stores --> Domain
    Stores --> Integrations
    Companion[companion] --> Domain
    Companion --> Types
    Domain --> Types["types"]
    Domain --> Preset["preset.json, read only by domain/preset.ts"]
    Integrations --> Types
    DriveSettings[Drive sync controls] --> DriveStore[Drive sync session]
    DriveStore --> Merge[Three-way merge]
    DriveStore --> Saved[Saved state and IndexedDB]
    DriveStore --> DriveAPI[Drive file and conditional writes]
    DriveAPI --> Google[Google Drive app folder]
    DriveAPI --> OAuth[Pages Functions for offline authorization]
    OAuth --> Consent[Google OAuth]
```

| Module | Responsibility |
| --- | --- |
| Pages and shared components | Display search and bookmarks, let users edit and reorder bookmarks, and provide controls for preferences, catalog selection, and backups. |
| `pages/home/components/CatalogList.vue` | Owns render identity for categories, groups and bookmarks. The editor supplies the sortable renderer and its drag lifecycle. The homepage uses the static renderer. |
| `stores/site.ts` | Owns the active category, the projected catalog, and the editor draft. Calls site tree operations and passes saved changes to the saved state store. |
| `stores/setting.ts` | Exposes saved preferences and resolves display language, appearance, and active view. |
| `stores/saved-state.ts` | Owns committed settings and catalogs, catalog revision checks, and writes that merge current data. |
| `stores/browser-state.ts` | Owns the IndexedDB record and transaction boundaries. |
| `stores/modal.ts` | Tracks the item being edited, form values, and the edit action. Each open dialog owns its visibility, validation errors, and pending save. Calls the site store to change the tree. |
| `domain/preset.ts` | Supplies the international catalog and daily bookmarks. |
| `domain/settings.ts` | Defines available preferences, labels, appearance values, defaults, and validation. |
| `domain/site-tree.ts` and `domain/catalog.ts` | Validate and edit the current bookmark tree. |
| `domain/sync-merge.ts` and `domain/sync-order.ts` | Compare the agreed snapshot to each device’s edits. Merge independent edits and choose the saved cloud value when concurrent changes disagree on a field. |
| `stores/drive-backup.ts` and `utils/google-drive.ts` | The store schedules synchronization and handles changes to the identity of the connected Drive file. The client handles Drive metadata, content, authorization requests and conditional writes. |
| `functions/api/drive/[action].js` | Exchanges OAuth codes, validates browser state, renews access and clears the connection. |
| `domain/backup.ts` and `domain/stored-json.ts` | Decode backup files and JSON from browser storage. Manual import, export and Drive validate the content using the rules of their file format before transferring data. |
| `domain/search-launcher.ts` and `domain/bookmark-search.ts` | Build destination URLs and rank bookmark matches for `@` mentions. |
| `domain/bookmark-mention.ts` | Resolve the `@` query at the caret, track selected bookmark ranges, and render the links at submission. |
| `pages/home/bookmark-import.ts` and `domain/bookmark-review.ts` | Parse exported folders and prepare import or organization previews. Import matches exact contents for same-name folders before pairing remaining folders in order. |
| `types/companion.ts` and `domain/model-bookmark.ts` | Share HTTP paths, model provider names, and the item, UTF-8 byte, title, and URL limits for model requests. The domain module prepares model input, calculates ordered batch ranges and checks that suggested groups partition the selected bookmarks exactly once. |
| `pages/home/local-companion.ts` | Reads companion status and validates model suggestions for the settings panels. |
| `composables/useBookmarkTools.ts` and `domain/bookmark-tools.ts` | Register browser WebMCP tools, validate their inputs, and apply bookmark operations through saved state. |
| `utils/favicon.ts` and `utils/cloud-backup.ts` | Resolve bookmark icons and handle encrypted WebDAV transfers, respectively. The WebDAV module classifies transfer and decryption errors. |
| `companion/` | Serves the local app on the loopback interface, connects to the chosen model, and shares a catalog with MCP clients over standard input and output. |
| `styles`, `components/AppProvider`, and `uno.config.ts` | Define base styles, apply theme variables, and configure UnoCSS utilities. |

Application components, stores, and composables declare their imports. `scripts/check-imports.mjs` reads TypeScript and Vue syntax to check layer boundaries and detect cycles, including imports from the Vite project root. The companion shares first-party code through the domain and type modules. Browser modules cannot import the companion or Node built-ins. The checked graph includes Pages Functions. The companion and Pages Functions can import their own modules and shared domain or type modules. Only the companion uses Node built-ins. The checker reserves the preset, native dropdowns, stored JSON decoding, and settings route decisions for their owners. The tree, search, and model input rules accept data as input. The browser export reader uses an HTML template to parse bookmark files.

Run `node scripts/check-imports.mjs --dot > dependencies.dot` to regenerate the complete first-party import graph for `src/`, `companion/` and `functions/`, including type imports. CI checks the same graph for cycles. The four standalone legal pages use a plain script in `public/` to resolve old language links. Vite declares their HTML entry points and the browser legal-page tests exercise those links.

## State ownership and data contracts

| State | Owner | Behavior and compatibility |
| --- | --- | --- |
| Built-in bookmarks | `src/preset.json` and `domain/preset.ts` | The site store receives a fresh catalog copy. |
| Preference choices and defaults | `domain/settings.ts` | The editor, saved settings, and backup import use one set of choices. |
| Custom catalog | Saved state store and the browser's IndexedDB record | Switching to a built-in catalog preserves the custom catalog and its order. `/add` appends to Quick saves. The site store records the original tree and revision at the start of an edit. Saved state compares the revision in the same transaction that writes the catalog. Backup restore can replace the catalog after confirmation. Browser storage and backup import share a tree decoder. |
| Saved preferences | Saved state store and the same IndexedDB record | Each preference selection merges its field into the latest committed settings. The settings store supplies locale and appearance to the UI. `AppProvider` follows the system appearance in automatic mode. |
| Active category, edit target, filters, and input | Site store, modal store, and page components | These values exist for the current session. The page initializes them again on reload. |
| Local backup | JSON fields `version`, `data`, and `settings` | Version 2 exports the custom catalog and preferences. `data` is `null` if the user has no saved custom catalog. Export reads a committed snapshot and rejects damaged stored values before creating a file. The export contains bookmarks and preferences. |
| Google Drive sync | One Drive app-data file and one IndexedDB record per browser | Manual pause belongs to the browser record. It applies across tabs and retains the connection, pending write and merge base. The receipt contains the last observed Drive file ID, ETag and normalized content. Before a conditional upload, the store saves its intent in IndexedDB. After Drive acknowledges the write, one transaction applies the merged catalog and settings and advances the receipt. An opaque write marker in the private Drive file lets a device recognize a completed request after a connection loss. |
| Paused Drive connection | The browser’s saved Drive state | If the previously connected file is missing or replaced, the connection pauses and retains local data. Resume syncing from the home cloud icon starts a new synchronization. The settings row can disconnect the device even while paused. |
| WebDAV backup | User's WebDAV resource and the browser's Web Crypto API | C2Tab backup files contain data encrypted with AES-GCM. PBKDF2 derives the key from the passphrase. Credentials and the passphrase stay in memory while the backup form is open. |
| Shared catalog | SQLite file selected by the user | The companion catalog API and desktop MCP writer check the SQLite revision. |

## External services and errors

- The launcher sends ordinary text to the selected destination on submission. Selecting an `@` result adds a bookmark to the current draft. The selected AI receives the question and its links after submission. ChatGPT is the default AI destination. Daily bookmarks rotate at local midnight.
- Built-in bookmarks use packaged icons. For a custom bookmark, the browser tries the supplied icon URL first, then a packaged icon if available, then external icon services. When all icon requests fail, the bookmark shows an initial. The image sets its referrer policy before loading the URL. Chromium and WebKit tests inspect the request received by a real HTTP server.
- Drive synchronization reads the private app-data file via the browser. The Cloudflare Pages function handles credentials. Deployment variables and the two authorization entry points are described in [Google Drive sync](../google-drive-backup.md).
- WebDAV backups use a file URL supplied by the user. Creating a backup requires that the file does not already exist. Before replacement, the browser verifies the passphrase and an ASCII-only strong ETag, then asks for confirmation. The conditional write fails if another device has changed the file. The page distinguishes connection, missing file, authentication, and decryption errors. See [WebDAV backup setup](../webdav-backup.md).
- Model credentials stay in the environment of the local companion. The model preview and the companion share the bookmark redaction rule. The companion applies it again before it sends a request and checks the selected provider.

## Configuration and operational boundaries

| Runtime | Configuration and failures |
| --- | --- |
| Static app | Vite provides the public Drive client ID and authorization mode to `utils/google-drive.ts`. UI components render operation errors and explicit retry actions. The startup error page handles a failed IndexedDB read. |
| Pages Functions | Deployment bindings supply the OAuth client credentials and cookie encryption key. `functions/api/drive/[action].js` owns the callback, token renewal and disconnect. Its tests use a synthetic authorization session. |
| Local companion | The loopback server checks browser origins. The model adapter reads provider configuration from the process environment. The server translates expected input errors into HTTP responses and reports unexpected handler failures with a generic message. |
| Desktop MCP | The stdio adapter opens the selected SQLite file with the requested access mode. Protocol output goes to stdout. Startup diagnostics go to stderr. The SQLite transaction owns the revision check. |
| Build and test | Vite owns the application and legal-page builds. GitHub Actions runs the browser suite on Chromium and WebKit. The README image check uses a pinned Chromium container. Separate worktrees can select independent preview ports through `C2TAB_TEST_PORT`. |

## Build and automated checks

- `npm ci` installs dependencies from the official npm registry using the lockfile. `npm run dev` starts the development server. `npm run build` writes the static site to `dist/`. Vite uses the Vue and UnoCSS plugins. The Vue compiler handles single-file component macros, and source files import framework functions and components.
- Squash each pull request into `main`. Keep the independent commits on the work branch during review.
- The pre-commit hook and GitHub Actions run `npm run check:architecture`. It checks imports, defaults, stored JSON, site trees, catalogs, and bundled favicons. CI also runs lint and checks TypeScript and Vue templates before building the site. Chromium and WebKit check the page shell, bookmark columns, shared save controls, directory switching, and backup restoration. Chromium also injects touch events to verify long-press dragging.
- The behavior checks import `.ts` files directly. GitHub Actions uses Node.js 22. During the upgrade, Node.js 20.20.2 reported `ERR_UNKNOWN_FILE_EXTENSION` for `scripts/check-site-tree.mjs`. Node.js 22.23.3 passed the same check. Node.js 22.18.0 enables type stripping by default. See the [Node.js 22 TypeScript documentation](https://nodejs.org/docs/latest-v22.x/api/typescript.html#type-stripping).

## Architecture review findings

The ownership review traced the homepage and editor, preferences, browser storage, manual and automatic backups, model HTTP requests, both MCP transports, static assets and legal pages through their production entry points. The import graph captures compile-time dependencies. The state and runtime tables above cover the IndexedDB, SQLite, HTTP, OAuth and stdio boundaries that imports alone cannot express.


| Area | Finding | Current implementation |
| --- | --- | --- |
| Browser cache and backup import | The cache used to accept any valid JSON. An object could reach code that expected an array. Backup import already validated the tree. | Both inputs use `readSiteTree`, which accepts older fields and valid empty arrays. |
| Appearance | `siteStyle` and VueUse used to persist appearance separately. Switching the system to dark mode could override an explicit light preference. | `AppProvider` derives appearance from `settings.siteStyle`. Chrome checks confirmed that explicit choices take precedence and automatic mode responds to system changes. |
| Architecture checks | Text matches depended on CSS classes, component names, and the spelling of route expressions. | Browser tests measure the shell, exercise drag at the breakpoint, and observe icon requests. The parser checks dependencies and state ownership. |
| Build tooling | Development and GitHub Actions share npm and `package-lock.json`. | Both install with `npm ci` before checks and builds. |
| Page styles | The browser supplies the root font size. The bookmark edit dialog uses `rem` for spacing. | At a 16px root font size, each input has 8px top and bottom margins. Action buttons have a 12px gap. |
| MCP bookmark operations | Browser WebMCP and companion stdio both implemented destination lookup, search and ordered moves. | Both adapters use `domain/bookmark-tools.ts` for schemas, parsing and tree operations. Their revision checks remain with their respective data stores. The companion validates credential-free URLs at its process boundary. |
| Configuration and permissions | The static client and an offline-enabled Pages deployment have different authorization lifetimes. | Vite chooses the public flow at build time; the Pages function validates its environment server-side. The sync store reports authorization, transport, invalid file and local storage errors to the UI. |
| Monitoring and authentication | The user's WebDAV service authenticates backup requests. | The browser talks directly to the user's service. The optional companion validates requests from the local app and limits MCP access to the shared catalog. |

See [architecture decisions](decisions.md) for design rationale, [progress](progress.md) for changes and verification, and the [task list](tasks.md) for open work and pending decisions.

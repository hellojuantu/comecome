# C2Tab architecture map

Cloudflare Pages serves C2Tab as a static Vue app. The browser stores bookmarks, preferences, workspaces, and prompt templates. A separate local companion can connect to a model or share a catalog with a desktop agent.

## Entry points and dependencies

`index.html` loads `src/main.ts`, which registers Pinia and Vue Router. The main routes share the home page component. The settings store derives the active view from the route name.

| Route | View |
| --- | --- |
| `/` | Search and the selected bookmark catalog |
| `/setting` | Preferences, catalog source, and backups |
| `/setting/bookmarks` | Bookmark editor |
| `/setting/about` | Project description and source link |
| `/tools/workspaces` | Workspace creation, starters, and launch |
| `/tools/bookmarks` | Browser bookmark import and organization preview |
| `/tools/prompts` | Prompt templates and variable inputs |
| `/tools/connections` | Optional model and shared catalog controls |

Preferences and the bookmark editor share a fixed action bar. **Save** commits the draft for the current page. **Cancel** returns home and discards that draft.

```mermaid
flowchart TD
    App["main.ts and App.vue"] --> Router["router/index.ts and vite-plugin-pages"]
    Router --> Home["pages/home"]
    Home --> Composables["composables"]
    Home --> Stores["stores"]
    Home --> Domain["domain"]
    Home --> Integrations["utils"]
    Composables --> Stores
    Stores --> Domain
    Stores --> Integrations
    Domain --> Types["types"]
    Domain --> Preset["preset.json, read only by domain/preset.ts"]
    Integrations --> Types
```

| Module | Responsibility |
| --- | --- |
| Pages and shared components | Display search and bookmarks, let users edit and reorder bookmarks, and provide controls for preferences, catalog selection, and backups. |
| `stores/site.ts` | Exposes the active category, the selected catalog, and the editor draft. Calls the site tree functions and saves the custom catalog in the browser. |
| `stores/setting.ts` | Normalizes saved preferences and resolves the display language, catalog source, and active view. |
| `stores/modal.ts` | Tracks the item being edited, form values, and the edit action. Calls the site store to change the tree. |
| `domain/preset.ts` and `domain/settings-merge.ts` | Supply the international catalog, daily bookmarks, and default preferences. |
| `domain/site-tree.ts` and `domain/catalog.ts` | Validate and edit the current bookmark tree. |
| `domain/backup.ts` and `domain/stored-json.ts` | Decode backup files and JSON from browser storage. Backup import validates the file before applying it. |
| `domain/search-launcher.ts` and `domain/bookmark-search.ts` | Choose search destinations and rank bookmark matches in the browser. |
| `domain/browser-bookmarks.ts` and `domain/bookmark-review.ts` | Read browser exports and prepare import or organization previews. |
| `utils/favicon.ts` and `utils/cloud-backup.ts` | Resolve bookmark icons and handle encrypted WebDAV transfers, respectively. The WebDAV module classifies transfer and decryption errors. |
| `companion/` | Serves the local app on the loopback interface, connects to the chosen model, and shares a catalog with MCP clients over standard input and output. |
| `styles`, `components/AppProvider`, and `uno.config.ts` | Define base styles, apply theme variables, and configure UnoCSS utilities. |

`scripts/check-imports.mjs` checks dependency direction and detects cycles. Domain modules take data as input and have no dependency on the browser, pages, or Pinia. Adapters handle third-party services. Add behavior to the module that already owns it, and check that ownership before importing across layers.

## State ownership and data contracts

| State | Owner | Behavior and compatibility |
| --- | --- | --- |
| Built-in bookmarks and preferences | `src/preset.json` and `domain/preset.ts` | Callers receive fresh copies of the defaults. |
| Custom catalog | Site store and the `cache` key in `localStorage` | Switching to a built-in catalog preserves the custom catalog and its order. Saving bookmark edits updates the custom catalog and selects it. The cache and backup import share a tree decoder. An unreadable cache leaves the built-in catalog available. A valid empty catalog stays empty. Import and reset can replace the catalog after confirmation. |
| Saved preferences | Settings store and the `settings` key in `localStorage` | Saving the preferences draft applies its changes. Missing settings receive defaults. Explicit values are preserved. `AppProvider` reads `siteStyle` and follows the system appearance only in automatic mode. |
| Active category, edit target, filters, and input | Site store, modal store, and page components | These values exist for the current session. The page initializes them again on reload. |
| Local backup | JSON fields `version`, `data`, and `settings` | Version 2 exports the custom catalog and preferences. `data` is `null` if the user has no saved custom catalog. The export excludes recent activity and WebDAV credentials. |
| WebDAV backup | User's WebDAV resource and the browser's Web Crypto API | C2Tab backup files contain data encrypted with AES-GCM. PBKDF2 derives the key from the passphrase. Credentials and the passphrase stay in memory while the backup form is open. |
| Workspaces and prompt templates | Browser storage for this origin | Saved records persist on reload. Prompt variable values stay in the page. The workspace and prompt editors compare the current record before saving a draft. |
| Shared catalog | SQLite file selected by the user | Model credentials are separate. Browser and MCP writes check the revision. Users preview agent changes before applying them. |

## External services and errors

- The launcher ranks tools and bookmark matches while you type. Enter opens the selected service, a command, or the highlighted result. ChatGPT is the default service. The destination receives the query when you submit it. Daily bookmarks rotate at local midnight.
- Built-in bookmarks use packaged icons. For a custom bookmark, the browser tries the supplied icon URL first, then a packaged icon if available, then external icon services. If all sources fail, the bookmark shows an initial and the link still works.
- WebDAV backups use a file URL supplied by the user. Creating a backup requires that the file does not already exist. Before replacement, the browser verifies the passphrase and asks for confirmation. A strong ETag prevents a write if another device has changed the file. The page distinguishes connection, missing file, authentication, and decryption errors. See [WebDAV backup setup](../webdav-backup.md).
- The hosted app does not store API keys. For optional model actions, the local companion reads credentials from its process environment and checks the selected provider before it sends the request.

## Build and automated checks

- `npm ci` installs dependencies from the lockfile. `npm run dev` starts the development server. `npm run build` writes the static site to `dist/`. Vite plugins generate type declarations for Vue components and automatic imports.
- The pre-commit hook and GitHub Actions run `npm run check:architecture`. It checks imports, defaults, stored JSON, site trees, catalogs, and bundled favicons. CI also builds the site and runs Playwright against the production build in Chromium. Coverage includes six bookmark columns on desktop, three on mobile, shared save controls, and custom bookmark content and order after switching catalogs.
- The behavior checks import `.ts` files directly. GitHub Actions uses Node.js 22. During the upgrade, Node.js 20.20.2 reported `ERR_UNKNOWN_FILE_EXTENSION` for `scripts/check-site-tree.mjs`. Node.js 22.23.3 passed the same check. Node.js 22.18.0 enables type stripping by default. See the [Node.js 22 TypeScript documentation](https://nodejs.org/docs/latest-v22.x/api/typescript.html#type-stripping).

## Architecture review findings

| Area | Finding | Current implementation |
| --- | --- | --- |
| Browser cache and backup import | The cache used to accept any valid JSON. An object could reach code that expected an array. Backup import already validated the tree. | Both inputs use `readSiteTree`, which accepts older fields and valid empty arrays. |
| Appearance | `siteStyle` and VueUse used to persist appearance separately. Switching the system to dark mode could override an explicit light preference. | `AppProvider` derives appearance from `settings.siteStyle`. Chrome checks confirmed that explicit choices take precedence and automatic mode responds to system changes. |
| Architecture checks | A text match in `check-architecture.mjs` treated unrelated uses of `Date.now()` as ID generation. | Behavior checks cover ID generation and compatibility. Import checks enforce module boundaries. The broad `Date.now()` match was removed. |
| Build tooling | Development and GitHub Actions share npm and `package-lock.json`. | Both install with `npm ci` before checks and builds. |
| Page styles | The browser supplies the root font size. The bookmark edit dialog uses `rem` for spacing. | At a 16px root font size, each input has 8px top and bottom margins. Action buttons have a 12px gap. |
| Monitoring and authentication | The user's WebDAV service authenticates backup requests. | The browser talks directly to the user's service. The optional companion validates requests from the local app and limits MCP access to the shared catalog. |

See [architecture decisions](decisions.md) for design rationale, [progress](progress.md) for changes and verification, and the [task list](tasks.md) for open work and pending decisions.

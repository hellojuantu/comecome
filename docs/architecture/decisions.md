# Architecture decisions

## Factory defaults

`src/preset.json` contains the built-in sites and daily bookmark IDs. Only `src/domain/preset.ts` reads the file. It gives the site store a copy of the catalog. Saving user data leaves the imported JSON unchanged.

`src/domain/settings.ts` owns preference defaults, choice IDs, labels, and appearance values. The preferences form uses its choices. The store normalizes saved values with the same function that the backup decoder uses. Missing settings take their default values. Backup import rejects a supplied setting when normalization would change it.

## Page width

The outer container has a maximum width of 1240 pixels and must fit the viewport. A fixed width at the `lg` breakpoint clipped the sixth column in viewports 1024 to 1239 pixels wide. Keep both `w-1240` and `max-w-full` on the container.

## Group list refresh

The original group list needed a new Vue key to remount. Its render store owned a counter that started at zero and incremented on refresh. Later changes removed forced catalog redraws.

## Edit targets

The site store owns the selected category because navigation reads it. The edit dialog records the group and site indexes when it opens. An earlier change also passed indexes directly to the code that set the icon background color. This kept an icon load failure from changing the next edit target.

Group headings appear as plain text on the homepage. A gray or theme-colored background marks an editable heading in settings.

## Search launcher

The launcher starts with the destination saved in Preferences, initially ChatGPT. Its selector can switch between ChatGPT, Claude, Perplexity, and Google for the current visit. With ordinary text, Enter submits the query to the selected destination. Only an explicit `@` opens bookmark matches. The launcher builds destination URLs at submission. Gemini stays in the AI bookmark group because its web composer opened empty in fresh Chromium sessions with either query parameter tested.

The launcher requests Google suggestions for ordinary input regardless of the selected destination. Google receives partial queries as the user types. The launcher submits a chosen suggestion to the selected destination. The Google script runs in a sandboxed frame with an opaque origin so it cannot access C2Tab's saved data.

An `@` at the caret searches the active bookmark directory locally. Selecting a result inserts a reference in the draft. The draft tracks only selected bookmark ranges, so email addresses and retyped names stay as text. On submission, the launcher replaces each reference with a Markdown link and sends the full question to the selected AI destination. Attaching a bookmark with Google selected switches to ChatGPT.

The slash menu uses the same input and suggestions list. `/add` opens the same bookmark form used in the editor and saves to Quick saves after confirmation. `/settings` opens Preferences. Neither action sends text to a provider.

`AppSelect` owns native dropdowns. The destination selector uses its icon slot and packaged provider images. Preferences and bookmark batch selection use text. The component supplies the caret, touch size, and focus indicator. The architecture check rejects private dropdown elements in Vue views.

The optional local companion supports model-assisted bookmark organization. The browser and companion use the same HTTP paths and provider names. Each model request names the provider that the user confirmed. The companion checks it before calling the model. The browser prepares consecutive batches of up to 50 bookmarks and 512 KiB of UTF-8 JSON after redaction. The companion enforces both limits. The range picker sends one batch after the user confirms it, and returns to the first range if the current range disappears after an edit.

The browser companion client validates model suggestions before returning them to settings. The companion validates the provider's response before sending its suggestions.

## MCP tool permissions

Each MCP tool records its public schema and its read or write handler in `companion/bookmark-tools.mjs`. The same registry determines which tools a session lists and which calls it dispatches. Write handlers require `--write`. The default session also opens SQLite in read-only mode. Every write uses the supplied catalog revision and checks it again when replacing the saved row.

## First-use navigation

The homepage has a launcher, bookmarks, and a settings button. Browser import and duplicate review are reached from the bookmark editor. Import reviews run on a separate route so applying an import cannot leave an older editor draft open. Preferences supplies the personalization prompt.

The prototype's workspace form required users to re-enter links that already fit in bookmark groups. Browsers can reopen saved groups, and dedicated tools can capture existing tabs. The prototype's prompt library required users to copy text and paste it into a new session, while major AI platforms can already reuse instructions. The first release uses short actions in the launcher. Revisit broader task resumption or saved instructions after observing repeated cross-platform use. [Chrome tab groups](https://support.google.com/chrome/answer/2391819) · [Toby session capture](https://www.gettoby.com/save-session) · [ChatGPT Projects](https://help.openai.com/en/articles/10169521-projects-in-chatgpt) · [Gemini Skills](https://support.google.com/gemini/answer/18560919)

## Homepage shell

Only the homepage used `TheDoc`, which wrapped its content in three divs. The homepage now carries those classes directly, including `mobile-doc` for narrow screens.

## Settings store

The `setting` Pinia store exposes saved preferences from `saved-state`. It derives the locale, theme, and icon presentation, and provides settings route flags and drag state. The domain settings module owns the available options.

## Drag delay

Dragging starts immediately on screens at least 640 pixels wide. Narrower screens use a 100-millisecond delay. The bookmark editor owns this media query, the sortable renderer and the drag lifecycle. Each list supplies its handle, grouping and reorder behavior.

## Color mode

The first cleanup made `toggleSiteStyle` the only function that wrote to `isDark`. It removed the unused `toggleDark` and `useSiteStyle` functions and corrected the spelling `toggleSiteSytle`. The app shell now derives `isDark` from the saved color mode and, in automatic mode, the system preference.

## User feedback

The reset dialog asks for confirmation. Settings actions use Naive UI's `useMessage()` for toast messages. `AppProvider` supplies the message provider. The backup panel shows results in its own status region.

## Settings navigation

The settings store derives `isSetting` from the active settings route. Groups, categories, and the header read this flag. The header button opens `/setting` from the homepage and returns home from settings.

## Settings route

`src/router/index.ts` registers the home page and its five settings routes. They share the parent view and its navigation guard. Home renders the active panel using the settings store. Explicit routes remove the component paths that the file scanner exposed. Unknown URLs return to the home page.

## Build plugin ownership

The Vite config uses only the Vue and UnoCSS plugins. Vue functions, router helpers, and Naive UI components are imported where they are used. This keeps the compiled dependency graph visible in the source. Vite 6 preserves the previous browser target and receives security patches. The lockfile uses the official npm registry. [Vite support policy](https://vite.dev/releases)

## Browser storage

The saved state module stores the custom catalog and preferences together in IndexedDB. A missing record uses the defaults. The first save writes the record. The module parses saved JSON through `src/domain/stored-json.ts`.

Linux WebKit could give a second tab stale `localStorage` values after a Web Lock changed owners. IndexedDB now reads, compares, and writes the saved state within one transaction. Preference saves merge changed fields into the current record. An editor save compares its starting catalog revision. Quick Add starts from the latest catalog. An aborted restore leaves both the catalog and preferences intact. Backups and Local connections read a committed snapshot.

## New record IDs

The site tree assigns available IDs for the editor, import, organization previews, and the MCP adapter. Imports and tests can supply an existing ID to preserve it. The dialog supplies the name and link. Updating a name alone preserves the link.

## Catalog list keys

Browser storage, version 2 backups, and the companion preserve numeric IDs supplied by existing catalogs. The shared API already round-trips distinct bookmarks with the same numeric ID. MCP operations select rows by position and check catalog revisions before writing. `CatalogList.vue` assigns its own keys to record objects and passes the same key function to the start page and the drag editor. Those keys live only as long as the list component.

## Matching imported folders

The import review reserves exact matches among folders with the same displayed name before pairing the remaining folders in catalog order. An exact match compares bookmark titles, URLs, tags, and repeat counts independent of bookmark order. This keeps existing group IDs and order even when a subsequent export reorders same-name folders or paths with the same flattened label. Browser exports can contain several folders with the same name and no source ID. If several change together, exact contents can match a different occurrence. The review shows the additions before saving them.

## Site icons

The icon resolver tries the user-supplied icon, a bundled icon if available, `0x3.com`, and finally gstatic. Image requests omit the `Referer` header. The project removed `api.iowen.cn` after its certificate expired.

## Icon background color

When all icon sources fail, the site displays an initial. Its background color comes from `src/utils/favicon.ts`, the only module that needs the color calculation.

## Pre-commit checks

The pre-commit hook runs the architecture checks. The proposed `lint-staged` configuration ran `eslint --fix` across the repository. Existing lint errors covered formatting and `==` comparisons, so enabling that configuration risked changing comparison behavior. Developers can run `npm run lint` separately.

## Style tools

The UnoCSS configuration keeps the two shortcuts used by the pages, `flex-center` and `icon-btn`. The project removed the JSX attribute transformer because it had no JSX files. It also removed the directives transformer because no stylesheet used `@apply`. The multiline truncation rule and the `btn` shortcut had no callers. Icon data comes directly from the Carbon JSON, so the project dropped the unused `@iconify/utils` dependency.

## Build tools

Pages use Vue single-file components and SCSS. With no JSX, TSX, or Less files, the project removed the corresponding plugins and the `less` dependency.

The app uses the standard Vue single-file component macros. Removing the extra macro plugin let the current Vue renderer build with the existing Vite configuration. App code imports its own components, stores, and composables directly, so the dependency check can read the import statements that the build uses.

The palette colors interactive accents on the home page. Bookmark editing and backup controls use neutral borders, surfaces, and focus indicators that follow light or dark appearance. Error and deletion states use their own colors.

## Homepage clock

The clock displays hours and minutes. The project removed unused lunar and Gregorian calendar calculations and the day of the week. It also removed `solarlunar-es`, `default-passive-events`, and `uuid` from the dependencies and the npm lockfile because no module imported them.

## Continuous integration

Pushes and pull requests run `.github/workflows/check.yml`. The workflow installs dependencies with `npm ci`, runs the architecture checks, builds the app for production, and tests that build in Chromium and WebKit. The simulated long-press drag runs in Chromium because it uses the Chrome DevTools Protocol. Development and CI use npm and the same `package-lock.json`.

## Dependency direction

Types can depend only on other types. Domain modules can depend on types and other domain modules. Utilities can depend on types and other utilities. Stores can use domain modules and utilities. Composables can use stores, and pages can use all these layers. The companion uses shared domain and type modules. The architecture check reads explicit imports and rejects dependency cycles.

## Edit forms

The dialog store fills in a site's name, link, icon, and background color when editing starts. For a group or category, it fills in only the name. Assigning those fields directly removed a generic helper that copied fields by matching keys.

## Catalogs, editing, and appearance

- The international catalog is the built-in source. Settings switches between it and the saved custom catalog. The custom catalog survives a source change. The editor opens the existing custom catalog if one exists. On the first edit, it starts with the visible built-in catalog. Saving selects the custom catalog.
- The homepage and bookmark editor share templates for rows and sites. Only the editor loads the drag components. Reordering updates the draft and the editor commits it after the drag ends. Bookmark names stay on one line and fade at the edge. Hover text and assistive technology expose the full name.
- The home grid and launcher resolve bookmark addresses as absolute URLs, as the catalog decoder and `@` references do. Storage, backups, and shared catalogs retain the original address. Editing a bookmark leaves an unchanged address intact and validates a new address before saving it.
- The preferences page saves each selection as a field update. The saved state store persists preferences. The app shell derives CSS variables and light or dark appearance from the saved theme and color mode.
- The browser encrypts backups and sends them to the user's WebDAV server. Conditional writes protect against concurrent changes on another device. The current JSON backup and browser data use the same catalog decoder. C2Tab can run as a static site. [WebDAV setup](../webdav-backup.md)

## Drive reconciliation and bookmark identity

Each device stores the last agreed file content and its ETag. A content hash can identify unchanged data, but merging two independent edits requires the values that preceded them. A pure merge takes the agreed snapshot, the local snapshot, and the current cloud snapshot and returns one result. JSON export and explicit WebDAV restore retain their whole-file semantics.

New bookmarks, groups and categories use random safe integers, checked against the local catalog. This retains the numeric public contract and lets disconnected devices allocate independently. Supplied IDs survive moves and renames. A JSON or companion catalog can contain two same-kind records with the same ID. On entry into sync each occurrence gets its own identity and retains its content and position. The Drive input boundary rejects duplicate identities.

When two devices assign different values to one field, use the current cloud value. Concurrent deletion and editing retain the edited bookmark. Chromium applies these rules to a bookmark entity. C2Tab applies the same precedence per field to retain unrelated edits, including a rename on one device and a move on another. Firefox also resolves updates automatically and can compare individual bookmark ages. Drive gives C2Tab a file revision and modification time for the entire file. [Chromium bookmark reconciliation](https://chromium.googlesource.com/chromium/src/+/05fdb580cccd27c30d132ddae36e4fdd412a0837/components/sync_bookmarks/bookmark_remote_updates_handler.cc#608) · [Firefox bookmark reconciliation](https://github.com/mozilla-firefox/firefox/blob/f6fd4acd62d41edb115e8ba4c55660d241a67d5d/third_party/rust/dogear/src/merge.rs#L1022-L1045)

The order of existing siblings belongs to their folder. A single-device reorder survives. If both devices reorder the same folder, the saved cloud order wins, with new entries from either device retained. This keeps ordering linear in the number of children.

A lost HTTP response can mean Drive accepted a conditional write. The private file carries the most recent opaque operation ID for each writer so its browser can recognize that write even after another device edits the file. The public JSON export contains only bookmarks and preferences. If the previously connected file disappears or is replaced, sync pauses with local data intact. An explicit reconnect uses the ordinary first-connection merge.

The home cloud can also pause a healthy connection. This choice belongs to the current browser. Its IndexedDB record keeps the acknowledged file and any pending upload, so resuming can reconcile a completed write with edits made while paused. Other devices keep their own connection state. Settings owns account disconnection and its confirmation.

## Saved-state reads at write boundaries

The homepage can render a default presentation if stored JSON is malformed. A command that exports data, modifies an existing value or publishes a catalog must distinguish a missing value from an unreadable value. The saved-state store makes that decision from a committed record. Quick Add checks the current catalog inside the write transaction. A preference change can initialize a catalog only when the stored catalog is absent. An explicit restore replaces the selected data.

Manual backup files allow partial preferences and repeated bookmark IDs. Drive snapshots have fully specified preferences and unique identities for three-way merging. Both formats share the bookmark and preference validators. The manual backup UI receives only the public backup fields. Readers requesting only a catalog can still work when unrelated preferences are damaged.

## Model and tool input contracts

The model provider returns group assignments and the browser receives a companion HTTP response. Each adapter decodes its own envelope. The domain checks names, membership and complete coverage of the selected items for both. The public MCP tool schemas supply input field names and limits to both transports. Bookmark text limits count Unicode code points. The separate model transfer limit measures the UTF-8 size of the serialized request.

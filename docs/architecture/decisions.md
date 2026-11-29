# Architecture decisions

## Catalogs and preferences

The homepage, editor, and WebMCP tools use one catalog. They show the built-in catalog until the first bookmark change saves a catalog. A saved catalog takes precedence even when it is empty. In the browser, `src/domain/preset.ts` is the only module that reads `src/preset.json`, which also contains the daily bookmark IDs and image paths.

`src/domain/settings.ts` owns preference defaults, option IDs, labels, and palette values. Preferences, saved state, and backup readers use the same choices. Missing preferences take their defaults. The backup reader rejects a supplied value that normalization would change.

The settings store resolves dark appearance for the app shell and launcher. It follows the system only in automatic mode. This prevents a system change from overriding an explicit choice, which could happen when the two modes were persisted separately. The palette colors homepage accents. Editor and backup controls use neutral surfaces, borders, and focus indicators.

## Home and settings

`src/router/index.ts` declares the homepage and four settings routes. They share one view and navigation guard. Settings subpages load on demand, and unknown routes return home. The header navigates between Home and Preferences. The Settings store derives the active panel from the route name, and Home keeps the clock to hours and minutes.

The app and legal pages share `src/styles/page-layout.css`. At desktop widths it gives the page frame a width of 1240 pixels and caps it at the viewport. The old fixed width clipped the sixth bookmark column in viewports 1024 to 1239 pixels wide.

The homepage and editor use the same catalog templates. The editor supplies a sortable renderer and owns the drag lifecycle. Dragging starts immediately at 640 pixels or wider and uses a 100 ms delay on narrower screens. Reordering updates the draft and the editor commits it when the drag ends. Bookmark and group labels stay on one line, with their full names available to assistive technology and on hover.

The dialog stores the edit target when it opens. A bookmark edit loads its name, URL, icon, and existing fallback color. A folder or category edit needs only the name. The homepage and launcher resolve saved URLs for navigation. The catalog keeps the supplied URL unless the user changes it, and the editor validates the replacement.

## Launcher

The destination starts with the saved preference, initially ChatGPT. The selector can switch to ChatGPT, Claude, Perplexity, or Google for the current visit. Enter submits ordinary text to the selected destination. Gemini is available as a bookmark. Its web composer opened empty when tested with two query parameters in fresh Chromium sessions.

Google supplies suggestions for ordinary text while the user types, regardless of the selected destination. Selecting a suggestion submits it to that destination. The Google autocomplete script runs in a sandboxed iframe with an opaque origin, which keeps C2Tab's saved data out of reach of the script.

Typing `@` at the caret opens a local search of the active catalog. A picked bookmark adds a reference to the draft. Select Open or press Alt+Enter to visit the highlighted bookmark in the current tab. The launcher tracks only the ranges it inserted, so email addresses and ordinary text are preserved. On submission it expands those references into Markdown links and sends them with the question. Attaching a bookmark while Google is selected switches the destination to ChatGPT.

`/add` opens the bookmark form and saves to Quick saves on confirmation. `/settings` opens Preferences. Both actions stay inside C2Tab. The slash menu and bookmark picker use the same launcher input and suggestions list.

`AppSelect` owns the native controls for the destination selector and settings dropdowns. It provides the caret, touch target, and keyboard focus treatment. The destination selector displays a packaged icon. The import checker enforces native dropdown ownership.

## Import and browser bookmark tools

The bookmark editor links to **Import & organize**. The separate route keeps a pending editor draft from surviving a successful import. It lets users preview a browser HTML import or the removal of exact duplicates from a folder before saving. Once previewed, the catalog is still subject to the same revision checks as other saves.

When an export repeats a folder name, import reserves matches by exact contents before pairing remaining folders in catalog order. An exact match compares titles, URLs, tags, and the number of repetitions without relying on bookmark order. This preserves existing folder IDs and order when an export rearranges folders with the same name. The HTML format can omit source IDs, so when several same-name folders change together, the contents alone may be insufficient to identify an occurrence.

`useBookmarkTools.ts` registers `list_bookmarks`, `search_bookmarks`, `add_bookmark`, `organize_bookmarks`, and `delete_bookmarks` through `document.modelContext` where available. The commands read the committed catalog, including the complete built-in catalog on a fresh device. Reads do not create a saved catalog. The first write saves the whole resulting catalog. A write needs the latest revision and an idle editor. IndexedDB compares the revision again before saving so a stale position cannot act on a different bookmark. The command parsers use the field names and limits in the published schemas. Bookmark text limits count Unicode code points.

Preferences supplies a copyable personalization prompt. It points assistants to the WebMCP tools in the shared C2Tab tab and to standard bookmark HTML when those tools are unavailable. The product uses existing bookmark groups and short launcher actions. Early workspace and prompt-library prototypes repeated capabilities that users already had in their browsers and AI tools. [Chrome tab groups](https://support.google.com/chrome/answer/2391819) · [Toby session capture](https://www.gettoby.com/save-session) · [ChatGPT Projects](https://help.openai.com/en/articles/10169521-projects-in-chatgpt) · [Gemini Skills](https://support.google.com/gemini/answer/18560919)

## Saved state and JSON backup

The browser keeps the saved catalog and preferences in one IndexedDB record. An export or write that relies on saved data distinguishes an absent value from damaged JSON. Quick Add reads the latest committed record and uses the built-in catalog when there is no saved catalog. An explicit restore replaces the catalog and preferences together, after confirmation. An aborted restore leaves the record intact.

In Linux WebKit, a second tab could still read stale `localStorage` after a Web Lock changed owners. IndexedDB now reads, checks, and writes the record in the same transaction. A preference save applies changed fields to the current record. An editor save compares the revision captured when editing started. WebMCP and manual export read committed state.

Version 2 JSON backups allow partial preferences and repeated numeric IDs. Drive snapshots require complete preferences and unique IDs per record kind. Version 2 writers derive the source field from the saved catalog. This keeps exported backups, browser state, and Drive snapshots readable by the previous release. Both formats validate the catalog with the same tree decoder. Manual export contains the saved catalog and preferences, with `data: null` when the browser still uses the built-in catalog. Catalog-only reads can still work if stored preferences are damaged.

New categories, groups, and bookmarks use random safe integers checked against the local catalog, which lets disconnected devices allocate IDs independently. Existing IDs survive moves and renames. When a catalog with repeated IDs enters Drive sync, the duplicate occurrences get unique IDs while keeping their positions and content. In the UI, `CatalogList.vue` assigns render keys to record objects so manual backups with repeated IDs can still be edited and reordered.

## Google Drive sync

A browser stores the last agreed file, its ETag, and its contents. A hash can tell whether something changed. The three-way merge needs the previous values to combine independent edits, so it uses the agreed, local, and current Drive snapshots. A null catalog represents the built-in bookmarks in each snapshot. This gives independent first edits the same baseline as the visible homepage.

If both devices edit the same field differently, the value currently saved in Drive wins. A concurrent edit keeps a bookmark that another device deleted. Unrelated changes, such as a rename on one device and a move on another, can both survive. C2Tab follows Chromium's choice of the saved remote value for competing edits. Firefox can compare individual bookmark ages, and C2Tab receives a modification time and revision for the whole Drive file. [Chromium bookmark reconciliation](https://chromium.googlesource.com/chromium/src/+/05fdb580cccd27c30d132ddae36e4fdd412a0837/components/sync_bookmarks/bookmark_remote_updates_handler.cc#608) · [Firefox bookmark reconciliation](https://github.com/mozilla-firefox/firefox/blob/f6fd4acd62d41edb115e8ba4c55660d241a67d5d/third_party/rust/dogear/src/merge.rs#L1022-L1045)

Order belongs to each folder. A reorder on one device survives. If both devices reorder the same folder, Drive's order wins and the merge keeps new entries from both devices. The ordering pass is linear in the number of children.

Before a conditional upload, the browser records the attempted write in IndexedDB. The private Drive file stores the latest opaque write ID per device. After a lost response, that ID lets the browser recognize a completed write even if another device has since updated the file. The browser records the accepted Drive version and applies its bookmarks and preferences in one transaction.

If the linked file is missing or replaced, sync pauses and keeps local data. Reconnecting runs the first-connection merge. The cloud menu can also pause a healthy connection for the current browser. A manual pause preserves the linked file, pending write, and merge base, so resuming can account for any edits or completed write that occurred while paused. Settings owns disconnection and its confirmation.

## Bookmark icons

The bookmark icon resolver tries the custom image URL, a packaged icon, 0x3, then Google's favicon service. The request omits the referrer. If every image fails, C2Tab shows the bookmark's initial on its saved or computed background color. The previous icon service was dropped after its certificate expired.

Known bundled monochrome icons follow C2Tab's own appearance so an embedded SVG's system preference cannot leave a black icon on a dark page. The browser tab uses `public/svg/favicon.svg`, and the header uses `public/svg/logo.svg` at its wider proportions.

## Build and verification

Vite uses the Vue and UnoCSS plugins. Vue files use the standard single-file component macros and explicit imports. UnoCSS provides its utility, attribute, and Carbon icon presets. Shared page geometry lives in CSS. npm and the lockfile supply the same dependencies in development and CI. [Vite support policy](https://vite.dev/releases)

The import checker parses TypeScript and Vue to enforce dependency direction and reject cycles. Types and domain code have no browser framework dependencies. Stores use domain rules and integration utilities. UI and composables use those layers. Pages Functions use their own code and can share domain and type modules. See the [architecture map](map.md) for entry points and owners.

Pre-commit runs the architecture checks. CI runs lint, type checks, the production build, Pages Function tests, static preview tests, and browser tests in Chromium and WebKit. The long-press drag test uses Chromium because it injects touch input through the Chrome DevTools Protocol. The README screenshot check uses a pinned Chromium build.

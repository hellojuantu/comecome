# Engineering history

This record tracks changes that explain the current code or a regression test. The [architecture map](map.md) lists today's entry points. The [earlier engineering log](https://github.com/hellojuantu/c2tab/blob/d11657137716c3314186bd28d930316e548a169f/docs/architecture/progress.md) preserves the original measurements, test counts and intermediate designs.

## Catalog and editor

The first cleanup moved tree edits and ID allocation into the domain. It made the preset module responsible for copying the built-in catalog. The editor later took ownership of drag-and-drop, so the homepage can display the same list without loading the editor's drag code.

The early catalog had regional variants. The homepage now ships one international catalog and saves the user's custom catalog separately. Settings originally had drafts and a page-level Save. Preferences now save each selection. The bookmark editor saves a confirmed edit or reorder. The [navigation study](navigation-study.md) records the earlier interaction.

Three regressions explain how the editor treats identity:

- Backups can contain repeated numeric IDs. Switching between groups with those IDs once left an extra link on screen. Each rendered list now identifies rows independently of stored IDs.
- Two imported folders can have the same name. Reordering them in an export used to duplicate their links. The import review first matches folders with identical contents, then pairs the remaining folders by occurrence.
- A queued write could outlive the Quick Add dialog and close the next one. The dialog that submitted a write now owns its result. Deleting a category also updates selection in the site store.

## Storage, backups and Drive

On Ubuntu WebKit, two queued imports once both reported success. A fresh tab exposed the lost edit. Catalogs and preferences now share an IndexedDB record. An editor or importer checks its expected revision in the transaction that writes the change. Browser tests cover two competing imports and a failed write.

A damaged catalog once looked like a missing one during Quick Add and JSON export. The saved-state store distinguishes the two. Tests verify that a failed read preserves the catalog and stops the download. Other cases cover a valid empty catalog, repeated IDs and public version 2 backups with relative icon paths.

Drive tests reproduced an upload that succeeded remotely but lost its response. A device could undo a later local edit when it retried. Two-device tests now cover that case, concurrent additions to Quick saves, a paused transfer, and a remote deletion alongside a local addition. The [Drive guide](../google-drive-backup.md) describes the user controls.

## Search, bookmark tools and previews

The launcher moved from provider shortcuts to explicit bookmark references. Typing `@` searches the active catalog locally. Browser tests cover choosing a link, dismissing and reopening the menu on touch, and submitting the chosen URL. A restored URL that once opened on the wrong origin now resolves the same way in a bookmark and in a question.

WebMCP writes use the revision returned by the page. Chromium exercised the published schemas, including a 512-emoji title that an earlier validator rejected. The browser tools and HTML import remain separate ways to edit bookmarks.

The Drive and launcher previews render production components in isolated browser sessions. A narrow-screen regression once put the Drive menu arrow almost five CSS pixels away from the cloud's center. The layout test now measures their alignment. The screenshot workflow compares the README images in pinned Chromium. [Fixture list](tasks.md)

## Retired code

- The desktop MCP process, its SQLite catalog and the WebDAV backup entry were retired in [PR #36](https://github.com/hellojuantu/c2tab/pull/36). Browser WebMCP reads and writes the catalog in the open tab.
- The local Ollama and OpenAI organizer was retired after the desktop integration. Its server, provider adapters, browser client, review controls, transfer types and setup guide were removed together. The test and preview tools still serve a static build over loopback.
- The site icon moved from a PNG to an SVG. Two browser fixtures kept referencing the old PNG after production pages switched. Both fixtures now use the published tab icon. The homepage header has a separate SVG drawn for its display size.
- The site uses npm and Vite. Earlier cleanup removed the unused package manager lockfile, generation plugins, styles, dependencies and icons. Import checks now read Vue and TypeScript syntax. CI checks the browser and Pages Functions boundaries and runs browser tests in Chromium and WebKit.

After the PNG was removed from the build, the production URL still served its cached bytes. Pages returns 410 for that URL so it cannot serve the old image or the app shell there. After deployment, run `node scripts/check-favicons.mjs https://c2tab.com` to check the exact retired URL and the current SVG.

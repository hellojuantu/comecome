# Navigation product comparison

We drove 0x3 and ComeCome in Chromium at widths of 1440, 390, and 320 pixels. Both show six bookmarks per row on desktop and three on mobile. We loaded nine long category names and could scroll to and select the last one on both sites at 390 pixels. [0x3 homepage](https://0x3.com/) · [0x3 settings](https://0x3.com/setting)

| Area | 0x3 | ComeCome |
| --- | --- | --- |
| Home catalog | The first category showed eight groups and 48 links in the test. | The first six groups show 36 links. **More** reveals the remaining groups. The page also shows a clock and an optional daily bookmark. |
| Search | The picker had 19 destinations. Typing `#gh` and pressing Tab switched to GitHub and kept the input focused. Escape cleared the query in the tested flow. | The picker has nine engines. Suggestions support arrow key navigation. Escape closes suggestions and preserves the query. |
| Catalog sources | Switches whole catalogs. Editing a bookmark or choosing another source updates the preview. The page-level Save persists the change. | Follows the display language by default. Switching sources preserves the custom catalog for later use. |
| Bookmark editing | Bookmark dialogs update the draft. The settings page's Save persists it. An unsaved draft can remain in memory across page navigation until reload. | Preferences and bookmarks are separate tabs under one Settings entry. Both use the same fixed action bar. **Apply** updates a bookmark draft, **Save** persists it, and **Cancel** discards it. |
| Mobile density | The measured mobile bookmark row was 26 pixels high. | The measured mobile bookmark row was 36 pixels high. The edit toolbar stays visible while the catalog scrolls. |

The 0x3 bookmark label uses clipping with an inset edge shadow. ComeCome uses a mask on its single-line labels and retains its own typography, color palettes, and clock. [0x3 public styles](https://0x3.com/css/app.6da5d30c.css)

## Homepage loading

We made three visits to each public site with fresh Chromium processes and an empty cache, alternating the sites on the same machine at 1440 × 900. ComeCome made 33 requests and transferred about 339 KB. 0x3 made 61–62 requests and transferred about 699 KB. ComeCome uses a compressed, same-origin icon atlas. 0x3 made 45 separate icon requests in this sample. All six visits rendered visible search and bookmarks without request or page errors.

The largest painted element on ComeCome was its daily image, which transferred about 133 KB. 0x3's was text. The sites show different content and the visits used public networks, so the timings are a local observation. [ComeCome live site](https://comecome-web.pages.dev/) · [0x3 live site](https://0x3.com/)

## Other start pages and bookmark tools

| Product | Observed behavior |
| --- | --- |
| nightTab | One input can search the web or find saved links by name or host. Editing has a dedicated entry. [Online demo](https://zombiefox.github.io/nightTab/) |
| Bonjourr | The clock and settings work with third-party requests blocked. Quick links can be edited with a context menu. [Online demo](https://online.bonjourr.fr/) · [Quick links documentation](https://bonjourr.fr/docs/widgets/quick-links/) |
| Tabliss | Its documentation treats search, quick links, and backgrounds as independent widgets. Its public demo did not render in the test environment. [Feature overview](https://tabliss.io/) |
| Raindrop.io | Search starts in one place. Collections and filters appear when needed. [Search documentation](https://help.raindrop.io/using-search) |

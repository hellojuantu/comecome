# Start page comparison

We compared 0x3 with an earlier version of C2Tab, then called ComeCome. We used Chromium at 1440, 390 and 320 pixels. For C2Tab's current launcher, catalog and editor, see the [architecture map](map.md).

## Using the two pages

| Interaction | 0x3 at the time of the study | C2Tab at the time of the study |
| --- | --- | --- |
| Opening the home page | The first category showed eight groups and 48 links. | Six groups of six links appeared first. **More** opened the remaining groups. |
| Choosing a search destination | The picker had 19 destinations. Typing `#gh` and pressing Tab selected GitHub and kept focus in the input. Escape cleared the query. | The picker had nine engines. Arrow keys moved through suggestions. Escape closed the suggestions and kept the query. |
| Switching catalogs | Switching selected a whole catalog. The settings preview showed edits before Save. | The default catalog followed the display language. The custom catalog survived a switch. |
| Editing a bookmark | The dialog updated a draft. Save persisted it. An unsaved draft could survive navigation within the page until reload. | Preferences and bookmarks had separate tabs. Apply updated the draft, Save persisted it, and Cancel discarded it. |
| Touch layout | Bookmark rows measured 26 pixels high. | Bookmark rows measured 36 pixels high. The edit toolbar stayed visible while scrolling. |

Both pages fit six bookmarks per row on desktop and three on mobile. At 390 pixels, we tested nine long category names and could scroll to the last one on each site. The 0x3 stylesheet clips long bookmark labels with an inset shadow. C2Tab used a mask on a single line. [0x3 homepage](https://0x3.com/) · [0x3 settings](https://0x3.com/setting) · [0x3 stylesheet](https://0x3.com/css/app.6da5d30c.css)

## What the home pages downloaded

We alternated three visits to each site on the same machine. Each visit started a fresh Chromium process with an empty cache at 1440 × 900. All six loaded the search box and bookmarks without page or request errors.

| Measurement | C2Tab | 0x3 |
| --- | --- | --- |
| Requests per visit | 33 | 61–62 |
| Approximate transfer per visit | 339 KB | 699 KB |
| Bookmark icons | Compressed, same-origin icon sheet | 45 individual icon requests |
| Largest painted element | Daily photo, about 133 KB | Text |

These figures describe the pages and public network during those visits. [C2Tab](https://c2tab.com/) · [0x3](https://0x3.com/)

## Other bookmark tools

- **nightTab** offered one input for web search and lookup by bookmark name or host. It had a separate editing entry. [Demo](https://zombiefox.github.io/nightTab/)
- **Bonjourr** displayed its clock and settings with third-party requests blocked. Quick links had an edit action in their context menu. [Demo](https://online.bonjourr.fr/) · [Quick links](https://bonjourr.fr/docs/widgets/quick-links/)
- **Tabliss** documented independent widgets for search, links and backgrounds. Its demo did not render in our test environment. [Features](https://tabliss.io/)
- **Raindrop.io** documented a single search entry that can narrow results by collection and filter. [Search guide](https://help.raindrop.io/using-search)

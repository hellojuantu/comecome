# Browser AI tools

C2Tab exposes bookmark tools through the browser's native WebMCP API when it is available. Open C2Tab in a supported AI browser and ask the agent to list, find, add, or organize your custom bookmarks. The page must stay open. HTTPS and trusted loopback addresses support the API.

Open **Settings → Preferences** and select **Copy prompt**. Paste it into your AI assistant's chat and share the open C2Tab tab with your assistant. If your client supports WebMCP, it can then use the four bookmark tools on that tab.

The page tools read and update the custom catalog stored in the current browser profile. In a client without these tools, ask your AI for a bookmark HTML file and import it under **Settings → Edit bookmarks → Import & organize**.

## Tool contract

| Tool | Input | Result |
| --- | --- | --- |
| `list_bookmarks` | `{}` | Saved custom `catalog` and opaque `revision`. The catalog is `null` when none is saved. |
| `search_bookmarks` | `query` | Matching sites, their zero-based `position`, and the current `revision`. Searches titles, URLs, tags, and category and group names. |
| `add_bookmark` | `title`, `url`, `categoryName`, `groupName`, `revision` | Updated catalog and revision. Creates missing categories and groups. |
| `organize_bookmarks` | `positions`, `categoryName`, `groupName`, `revision` | Updated catalog and revision. Moves selected sites to the end of the destination in the supplied order. |

A position has the shape `{ "category": 0, "group": 0, "site": 0 }`. Positions identify bookmarks within one revision, including bookmarks with duplicate numeric IDs. Read the current catalog or search results before writing. A stale revision fails without changing saved bookmarks.

Results have `ok: true` on success. Failures have `ok: false` and an `error` containing a `code` and `message`. Writes fail while the bookmark editor has unsaved changes. Storage failures leave the saved catalog intact.

For example, call `list_bookmarks`, then pass its revision to `add_bookmark`:

```json
{
  "title": "Vue documentation",
  "url": "https://vuejs.org/",
  "categoryName": "Development",
  "groupName": "Documentation",
  "revision": "the revision returned by list_bookmarks"
}
```

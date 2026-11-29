# Browser AI tools

Open C2Tab in a browser that supports the native WebMCP API. Keep the tab open while your assistant works. The API is available over HTTPS and on trusted loopback addresses.

In **Settings → Preferences**, select **Copy prompt**. Paste the prompt into your assistant's chat and share the open C2Tab tab. The assistant can then list, find, add, or organize your custom bookmarks.

The tools use the custom catalog saved in the current browser profile. If your assistant cannot use WebMCP, ask it for a bookmark HTML file. Import the file under **Settings → Edit bookmarks → Import & organize**.

## Tool contract

| Tool | Input | Result |
| --- | --- | --- |
| `list_bookmarks` | `{}` | Saved custom `catalog` and opaque `revision`. If there is no saved catalog, `catalog` is `null`. |
| `search_bookmarks` | `query` | Matching bookmarks, their zero-based `position`, and the current `revision`. Searches titles, URLs, tags, categories and group names. |
| `add_bookmark` | `title`, `url`, `categoryName`, `groupName`, `revision` | Updated catalog and revision. Creates missing categories and groups. |
| `organize_bookmarks` | `positions`, `categoryName`, `groupName`, `revision` | Updated catalog and revision. Appends the selected bookmarks to the destination in the order given. |

A position looks like `{ "category": 0, "group": 0, "site": 0 }`. It identifies a bookmark within a revision even if two bookmarks share a numeric ID. Pass the revision returned by a catalog read or search when you write. If a write returns `conflict`, read the catalog and positions again before retrying.

Successful results have `ok: true`. Failures have `ok: false` and an `error` with a `code` and a `message`. Writes fail while the bookmark editor is saving or has unsaved changes. A storage failure leaves the saved catalog intact.

Call `list_bookmarks` and pass the returned revision to `add_bookmark` as shown below.

```json
{
  "title": "Vue documentation",
  "url": "https://vuejs.org/",
  "categoryName": "Development",
  "groupName": "Documentation",
  "revision": "the revision returned by list_bookmarks"
}
```

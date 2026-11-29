# Organize C2Tab bookmarks

The browser tools use the custom bookmark catalog in the C2Tab tab the user shares. The user can copy the link to this guide in **Settings → Preferences → Copy prompt**. Follow the user's language when reporting changes.

## Connect to the shared tab

Use only the existing C2Tab tab the user identifies or shares in their usual browser profile. If they have not shared a tab, ask them to open C2Tab in that profile and share the tab. Do not open another browser, a temporary profile, or a private window. A supported browser exposes the tools through WebMCP on HTTPS or a trusted loopback address.

Use only the bookmark sources, frequently visited sites, or site list the user authorizes. Exclude passwords, cookies, tokens, and unrelated files.

## Organize the catalog

1. Call `list_bookmarks` in the shared tab. If the user only asks to see the catalog, report the result and stop.
2. Match sites by URL and keep existing bookmarks. Group sites by purpose. Use `add_bookmark` for missing links and `organize_bookmarks` to move existing entries.
3. Use the latest revision for each write. After a write, use its returned revision. If a write conflicts, read the catalog and positions again before deciding which changes still apply.
4. Report which sites you added or moved and where the user can find each group. After the user reviews and accepts the changes, ask whether they want recurring updates and how often. Schedule updates only with explicit consent and only if the client can access the same catalog and authorized sources at the scheduled time.

## Use a bookmark HTML file

If the client cannot access an authorized bookmark source, help the user export it once as bookmark HTML. If the shared tab or its tools are unavailable, prepare a standard Netscape bookmark HTML file from the authorized data. Escape bookmark titles and URLs, and include no scripts. The user can review and import the file under **Settings → Edit bookmarks → Import & organize**.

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

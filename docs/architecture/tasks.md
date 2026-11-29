# Engineering backlog

## Open questions

- **Importing folders with the same name.** When several folders share a name, an HTML export may give us neither a stable folder ID nor any unchanged bookmarks to match. Collect an example before changing how the importer pairs folders. Test any change by importing the same file twice.
- **Returning to a set of tabs.** If people repeatedly reopen the same links and instructions across AI chats, compare that workflow with saved browser tab groups before building another workspace view.
- **Touch controls on iOS.** Check the native destination picker and long-press dragging on a physical iPhone before changing either interaction. The WebKit tests cover emulated viewports.

## Fixtures for review

| State | How to inspect it |
| --- | --- |
| Drive connected, paused, or awaiting disconnect confirmation | Run `npm run preview:drive`. The fixture opens one synced session and one paused session. Open Preferences in either session and choose **Disconnect** to see the confirmation. Check the cloud icon, hover text, and the action available after pausing or resuming. See the [Drive preview guide](../drive-preview.md). |
| Homepage command and bookmark menus | Run `npm run preview:launcher -- --dark --narrow`. The launcher uses the default catalog. Type `@`, move past the visible rows, choose a bookmark, then enter a query with no matches. |
| HTML import with repeated links or stale data | A standalone fixture is still on the backlog. The browser suite already imports nested folders, cancels a preview and changes the catalog from another tab before applying one. See [the import tests](../../tests/browser/bookmark-toolkit.spec.mjs). |

Keep write failures, Drive upload races, WebMCP revision mismatches and OAuth callbacks in automated tests. The result to inspect is a stored record, request count, or HTTP response.

The [progress record](progress.md) lists completed work. The [decisions](decisions.md) explain the rules that still apply.

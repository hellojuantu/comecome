# Preview Google Drive sync

Install the project dependencies, then run these commands.

```sh
npx playwright install chromium
npm run preview:drive
```

The command builds C2Tab and opens two Chromium windows with the same sample bookmarks and separate simulated Drive accounts. One window starts synced. The other starts paused. Close both windows to exit.

- Hover over the cloud icon for the sync status. Open its menu to see when the Drive file was last updated. **Pause syncing** lets you keep editing in this browser, even after reloading. **Resume syncing** merges the edits with the same Drive file.
- To check the disconnect prompt, open **Settings → Preferences** and select **Disconnect**. Cancel to keep the connection. Confirm to return to **Connect**.
- Run `npm run preview:drive -- --narrow` to try the 360px touch layout. Tap the cloud icon to open its menu.
- Run `npm run preview:drive -- --narrow --state syncing` to watch the upload arrow. Use `--state checking` to see the connection spinner. The fixture holds the simulated request while you inspect it. Add `--settings` to see the disabled action and its status label in Preferences.
- Use `--state disconnected`, `synced`, `paused`, or `failed` to open that state alone.
- Run `npm run preview:drive -- --capture .audit/drive-preview` to capture the six states at 1280px and 360px. Open `index.html` in the output folder to compare them.

The preview uses temporary browser data and handles Drive requests locally.

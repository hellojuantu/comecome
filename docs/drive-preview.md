# Preview Google Drive sync

Install the project dependencies, then run:

```sh
npx playwright install chromium
npm run preview:drive
```

The preview builds C2Tab from source and opens two Chromium windows. Both start with the same sample bookmarks, each with its own simulated Drive account. One window has finished syncing. In the other, sync has been paused from the home page. Close both windows to exit.

- Hover over the cloud icon for the sync status. Open its menu to see when the Drive file was last updated. Choose **Pause syncing** to pause in this browser. You can keep editing while paused, even after reloading. **Resume syncing** merges your changes with the same Drive file.
- Open **Settings → Preferences** and choose **Disconnect** to see the confirmation. Cancel to keep the connection. If you confirm, **Connect** appears in its place.
- Run `npm run preview:drive -- --narrow` for a 360px touch viewport. Tap the cloud icon to open its menu.
- Run `npm run preview:drive -- --capture .audit/drive-preview` to capture the 1280px and 360px views. Open `index.html` in the output folder to see the screenshots. The captions include the desktop hover text and the disconnect prompt.

The preview uses temporary browser data and handles Drive requests locally.

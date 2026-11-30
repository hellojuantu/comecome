# Google Drive sync

Select the cloud icon on the home page to connect Google Drive. You can also choose **Connect** beside **Google Drive sync** under **Preferences → Sync and backups**. Use the same Google account on each device and authorize C2Tab when Google asks. Your browser sends bookmark and preference changes directly to one JSON file in C2Tab's private Drive app folder. Edits and deletions can reach every device connected to the file.

## How edits sync

C2Tab merges edits automatically. If you rename a bookmark on one device and move it on another, C2Tab keeps both changes. If two devices change the same field to different values, the value already saved in Drive wins. A deletion takes effect if the other copy is unchanged. If another device edits the bookmark, C2Tab keeps the edited copy.

## Pause or resume on this device

Choose **Pause syncing** from the cloud menu to keep editing locally. All C2Tab tabs in this browser stay paused through a restart. Other devices keep syncing. When you choose **Resume syncing**, C2Tab merges the edits made in this browser and in Drive since the last sync. Drive may still receive an upload the browser sent before you paused.

If your deployment supports automatic reconnection, C2Tab checks Drive when you reopen the page with sync active. If neither copy changed and no upload is pending, C2Tab skips the upload. Hover over the cloud icon for the status, or open the menu to see the last known Drive update. Use **Retry** after a failed transfer. If Google needs renewed authorization, choose **Resume syncing** to start it.

If the linked file disappears or another file takes its place, C2Tab pauses sync and keeps your local bookmarks and preferences. Choose **Resume syncing** to merge with the replacement file or recreate the missing file from this device.

To disconnect this browser, choose **Disconnect** in Preferences and confirm. This works while sync is paused. Other devices still have access to the Drive file. You can also remove C2Tab's authorization in your Google Account. To save a separate copy, choose **Export JSON** under **Local backup file**.

## Configure a Cloudflare Pages deployment

1. Enable the Google Drive API. Configure the OAuth audience and use a **Web application** client. Keep the same Google Cloud project to retain access to existing backups. Use only the `https://www.googleapis.com/auth/drive.appdata` scope.
2. Register your deployment's exact redirect URI. The official site uses `https://c2tab.com/api/drive/callback`.
3. Open **Settings → Variables and Secrets** in the Pages project and select **Production**. Set `GOOGLE_DRIVE_CLIENT_ID` to the public web client ID. Store `GOOGLE_DRIVE_CLIENT_SECRET` and `GOOGLE_DRIVE_COOKIE_KEY` as encrypted secrets. Generate the cookie key from 32 cryptographically random bytes encoded in base64. Changing the key makes browsers connect again.
4. Set the public build variable `VITE_GOOGLE_DRIVE_OFFLINE=true` and redeploy the frontend and Pages Functions together. Keep production credentials out of previews. A browser that previously used the browser-only flow needs to authorize once more to enable automatic renewal.

The Pages Function exchanges authorization codes and renews access. It saves the renewal credential in an encrypted, HTTP-only, host-only cookie for up to 180 days. Short-lived access tokens stay in page memory. If you clear cookies or revoke authorization, connect again. C2Tab syncs while the page is open.

For a static deployment, set the public build variable `VITE_GOOGLE_DRIVE_CLIENT_ID` and register the site under the client's authorized JavaScript origins. Leave the offline flag unset. Users connect again when they reopen the page.

[Google offline access](https://developers.google.com/identity/protocols/oauth2/web-server#offline) · [Drive app data folder](https://developers.google.com/workspace/drive/api/guides/appdata) · [Pages secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)

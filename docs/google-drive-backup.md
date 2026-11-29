# Google Drive sync

In **Preferences → Sync and backups**, choose **Connect** beside **Google Drive sync** on each device. Use the same Google account on each one. Google asks for authorization when needed. C2Tab syncs custom bookmarks and preferences through one JSON file in its private Drive app folder. The file also stores a random write marker for each browser profile that has uploaded changes. C2Tab uses these markers to recognize a completed upload if its response is lost. The browser sends changes directly to Google. Changes and deletions from a connected device can reach your other devices.

C2Tab merges ordinary edits automatically. Moving a bookmark on one device and renaming it on another keeps both changes. When two devices change the same field to different values, C2Tab keeps the saved Drive value. A deletion takes effect when the other copy is unchanged. Editing a bookmark on one device while deleting it on another preserves the edit.

If the linked Drive file disappears or a different file takes its place, C2Tab pauses sync and keeps the bookmarks and preferences on this device. Select the cloud icon on the homepage and choose **Resume syncing** to merge with the replacement or recreate a missing file from this device.

Select the cloud icon on the homepage and choose **Pause syncing** to keep editing locally. The pause applies to all C2Tab tabs in this browser and survives a restart. Other devices continue syncing. Choose **Resume syncing** in the same menu to merge the changes made on either side since the last sync. An upload already sent when you pause may still reach Drive.

When sync is active and automatic reconnection is enabled, reopening C2Tab checks Drive for changes. If your local data and the Drive file are unchanged and no upload is pending, C2Tab skips the upload. Hover over the home cloud icon to see the sync status. Open its menu to see the last known cloud update. Failed transfers offer **Retry**. If Google requires renewed authorization, **Resume syncing** opens the authorization flow.

To disconnect this browser, choose **Disconnect** in Preferences and confirm. The same action is available while sync is paused. The Drive file remains available to other connected devices. You can also remove C2Tab’s authorization in your Google Account. For an independent snapshot, choose **Export JSON** under **Local backup file**.

## Configure a Cloudflare Pages deployment

1. Enable the Google Drive API and configure the audience for a Google OAuth **Web application** client. Keep the same Google Cloud project to retain access to existing backups. Use only the `https://www.googleapis.com/auth/drive.appdata` scope.
2. Register the exact authorized redirect URI for the deployment. For the official site this is `https://c2tab.com/api/drive/callback`.
3. Under the Pages project’s **Settings → Variables and Secrets**, select **Production**. Set the text variable `GOOGLE_DRIVE_CLIENT_ID` to the public web client ID. Set `GOOGLE_DRIVE_CLIENT_SECRET` and `GOOGLE_DRIVE_COOKIE_KEY` as encrypted secrets. Generate the latter from 32 cryptographically random bytes encoded in base64. Changing this key requires browsers to connect again.
4. Set the public build variable `VITE_GOOGLE_DRIVE_OFFLINE=true` and redeploy the frontend and Pages Functions together. Keep production credentials out of preview builds. A previous browser-only connection needs one new authorization to enable automatic renewal.

The function exchanges authorization codes and renews access for the browser. It stores the renewal credential in an encrypted, HTTP-only, host-only cookie. Each cookie is valid for up to 180 days. Short-lived access tokens stay in page memory. Clearing cookies or revoking authorization requires a new connection. The page must be open to sync changes.

Static deployments can keep the browser-only flow. Set the public build variable `VITE_GOOGLE_DRIVE_CLIENT_ID`, register the site under the client's authorized JavaScript origins, and leave the offline flag unset. Users connect again after reopening the page.

[Google offline access](https://developers.google.com/identity/protocols/oauth2/web-server#offline) · [Drive app data folder](https://developers.google.com/workspace/drive/api/guides/appdata) · [Pages secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)

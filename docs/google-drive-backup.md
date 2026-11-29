# Google Drive backup

Choose **Preferences → Backups → Connect Google Drive** and select a Google account. C2Tab stores custom bookmarks and preferences as JSON in its private Google Drive app folder. The browser sends the backup directly to Google.

On a deployment with automatic reconnection, opening C2Tab again resumes backup on that browser, including from the homepage. Select the backup status beside Settings to see when the cloud backup was last updated. Opening the page checks the file and preserves its timestamp. If Google requires your authorization again, choose **Reconnect Google Drive** there. If the remote backup changed independently, C2Tab pauses for review before replacing local data. Disconnecting clears the connection in this browser. The cloud backup remains available for recovery. You can also remove C2Tab’s authorization in your Google Account.

## Configure a Cloudflare Pages deployment

1. Enable the Google Drive API and configure the audience for a Google OAuth **Web application** client. Keep the same Google Cloud project to retain access to existing backups. Use only the `https://www.googleapis.com/auth/drive.appdata` scope.
2. Register the exact authorized redirect URI for the deployment. For the official site this is `https://c2tab.com/api/drive/callback`.
3. Under the Pages project’s **Settings → Variables and Secrets**, select **Production**. Set the text variable `GOOGLE_DRIVE_CLIENT_ID` to the public web client ID. Set `GOOGLE_DRIVE_CLIENT_SECRET` and `GOOGLE_DRIVE_COOKIE_KEY` as encrypted secrets. Generate the latter from 32 cryptographically random bytes encoded in base64. Changing this key requires browsers to connect again.
4. Set the public build variable `VITE_GOOGLE_DRIVE_OFFLINE=true` and redeploy the frontend and Pages Functions together. Keep production credentials out of preview builds. A previous browser-only connection needs one new authorization to enable automatic renewal.

The function exchanges authorization codes and renews access for the browser. It seals the renewal credential in an encrypted, HTTP-only, host-only cookie valid for up to 180 days. Short-lived access tokens stay in page memory. Clearing cookies or revoking authorization requires a new connection. The page must be open to upload local edits.

Static deployments can keep the browser-only flow. Set the public build variable `VITE_GOOGLE_DRIVE_CLIENT_ID`, register the site under the client's authorized JavaScript origins, and leave the offline flag unset. Users connect again after reopening the page.

[Google offline access](https://developers.google.com/identity/protocols/oauth2/web-server#offline) · [Drive app data folder](https://developers.google.com/workspace/drive/api/guides/appdata) · [Pages secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)

# Google Drive backup

Open **Preferences → Backups → Connect Google Drive** and choose an account. C2Tab stores its JSON backup of custom bookmarks and preferences in the app’s private Google Drive folder. The Google account owns the backup. Google Drive stores its contents as JSON.

While this tab is connected, saving a bookmark or preference updates the backup. The backup status shows when an upload succeeds. Connect again after reloading the page or when Google asks for authorization. To restore on a new device, open the same C2Tab deployment and connect the same Google account. C2Tab checks for an existing backup first and asks before replacing browser data. Disconnecting stops backups from the current tab.

## Configure a deployment

1. In [Google Cloud Console](https://console.cloud.google.com/), select a project and enable the Google Drive API.
2. In Google Auth Platform, configure the app's branding and audience. For an external test, choose **Testing** and add the Google account that will try the backup to **Test users**.
3. Create an OAuth client of type **Web application**. Add the exact scheme, hostname, and port of each deployment under **Authorized JavaScript origins**. The requested permission is `https://www.googleapis.com/auth/drive.appdata`.
4. Set `VITE_GOOGLE_DRIVE_CLIENT_ID` to the public web client ID in the build environment. For local development this can go in the ignored `.env.local` file. Rebuild the site after changing the ID. Use the same Google Cloud project for releases that should read existing backups.

The browser uses Google Identity Services to obtain a short-lived access token. Keep the web client secret out of the site. [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model) · [Drive app data folder](https://developers.google.com/workspace/drive/api/guides/appdata)

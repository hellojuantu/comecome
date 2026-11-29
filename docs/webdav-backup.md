# Back up and restore bookmarks with WebDAV

For existing WebDAV backups, open the [legacy WebDAV controls](https://c2tab.com/setting?backup=webdav). The regular Preferences screen offers Google Drive and local JSON files.

You need an existing folder on a WebDAV server where you can read and write files. Use HTTPS for both C2Tab and the WebDAV server in production.

## Save a backup

1. Open **Preferences**. Under **Sync and backups**, expand **Encrypted cloud backup · WebDAV**.
2. In **WebDAV file URL**, enter the full HTTPS address of the file, such as `https://dav.example.com/backups/c2tab.bin`. The first save creates the file.
3. If the server requires Basic authentication, enter your username in **Account (optional)** and your app password in **WebDAV app password**.
4. Enter a separate **Encryption passphrase** and keep a copy. You need it to restore or replace the backup. C2Tab cannot recover it.
5. Select **Save to cloud**. If the file already contains a C2Tab backup, confirm that you want to replace it.

Your browser derives a key with PBKDF2-SHA-256 and encrypts the file with AES-256-GCM. C2Tab keeps the account, app password, and passphrase in memory while the backup form is open. For an unencrypted local copy, select **Export JSON**.

## Restore on another device

1. On the other device, open **Preferences** and expand **Encrypted cloud backup · WebDAV** under **Sync and backups**.
2. Enter the same file URL and encryption passphrase. If the server requires authentication, enter your WebDAV credentials.
3. Select **Load from cloud**. Review the number of bookmarks that will replace your custom catalog before you confirm. C2Tab also restores the saved catalog source and preferences.

Backups include your saved custom catalog even when you use a built-in catalog. If the backup has no custom catalog, C2Tab asks before clearing the one on this device. To migrate an older, unversioned JSON backup, select **Import JSON**. C2Tab saves its bookmarks as your custom catalog and switches to it.

## Configure cross-origin access

If C2Tab and WebDAV have different origins, configure CORS on the WebDAV server or its reverse proxy. Include the following headers on preflight responses, successful responses, and file-not-found responses.

| Response header | Value |
| --- | --- |
| `Access-Control-Allow-Origin` | The C2Tab origin, such as `https://c2tab.com` |
| `Access-Control-Allow-Methods` | `GET, PUT, OPTIONS` |
| `Access-Control-Allow-Headers` | `Authorization, Content-Type, If-Match, If-None-Match` |
| `Access-Control-Expose-Headers` | `ETag` |

Point the file URL directly at the readable, writable resource. To replace a file, the server must expose a single quoted strong ETag containing only ASCII characters and support conditional PUT requests. C2Tab uses that tag in `If-Match`. Some browsers change non-ASCII tag bytes in transit. C2Tab can still load a backup when the server uses such a tag. If another device changes the file during a save, C2Tab reports a conflict. Load the remote backup before saving again. [HTTP entity tags](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.8.3)

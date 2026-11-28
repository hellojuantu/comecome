
# ComeCome

[ComeCome](https://dock.xbarry.com/) is a minimal browser start page for searching the web and organizing bookmarks.

![ComeCome home page](public/img/index.png)

![ComeCome settings](public/img/settings.png)

## Features

- Edit bookmarks and drag them to reorder them.
- Choose a search engine and get suggestions from supported engines.
- Switch between the Moon White, Early Spring, Vast Ocean, and Endless Desert palettes. Choose light, dark, or system appearance.
- Browse built-in catalogs for mainland China and international sites. Both start with AI tools. By default, the catalog follows the display language. ComeCome keeps your custom catalog when you switch sources.
- Import and export JSON backups. Use your own WebDAV server for [encrypted cloud backups](docs/webdav-backup.md).

## Development

Use Node.js 22.18 or later in the 22.x series. Install dependencies with npm using `package-lock.json`.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:1890/](http://127.0.0.1:1890/) to use the local site. Development and production preview use the same address.

Run the architecture checks and build before committing.

```sh
npm run check:architecture
npm run build
```

The browser tests use the production build. Install the Chromium headless shell once, then run the tests after building.

```sh
npx playwright install --only-shell chromium
npm run check:browser
```

See the [architecture map](docs/architecture/map.md) for module boundaries and data flow.

## Deployment

After a push to `main` passes the browser tests, GitHub Actions publishes the tested build to the `comecome` Cloudflare Pages project at [dock.xbarry.com](https://dock.xbarry.com/). The workflow uses the `CLOUDFLARE_API_TOKEN` repository secret and the `CLOUDFLARE_ACCOUNT_ID` repository variable.

## Credits

- ComeCome is based on [Moon-Web-Start](https://github.com/jic999/moon-web-start).
- The navigation takes inspiration from [0x3](https://0x3.com/).

## About

Juantu maintains ComeCome under the [MIT License](LICENSE). Report problems or share feedback in [GitHub Issues](https://github.com/hellojuantu/comecome/issues).

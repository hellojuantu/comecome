
# C2Tab

Less noise. More focus.

A minimal start page for the AI era.

[Open C2Tab](https://c2tab.com/)

![C2Tab home page](public/img/index.png)

![C2Tab settings](public/img/settings.png)

## Features

- Edit bookmarks or drag them into a new order.
- Choose a search engine or let C2Tab select Bing in mainland China and Google elsewhere.
- Switch between the Moon White, Early Spring, Vast Ocean, and Endless Desert palettes. Choose light, dark, or system appearance.
- Browse built-in catalogs for mainland China and international sites. Both start with AI tools. By default, the catalog follows the display language. C2Tab keeps your custom catalog when you switch sources.
- Discover one bookmark a day in your display language.
- C2Tab stores your bookmarks and preferences in your browser. Export or import JSON backups or use your own WebDAV server for [encrypted cloud backups](docs/webdav-backup.md).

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

## Credits

- C2Tab is based on [Moon-Web-Start](https://github.com/jic999/moon-web-start).
- The navigation takes inspiration from [0x3](https://0x3.com/).

## About

Juantu maintains C2Tab under the [MIT License](LICENSE). Report problems or share feedback in [GitHub Issues](https://github.com/hellojuantu/c2tab/issues).

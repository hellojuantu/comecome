# C2Tab

Less noise. More focus.

Open your bookmarks, search the web, or ask an AI assistant from your start page.

[Open C2Tab](https://c2tab.com/)

![C2Tab home page in light mode, with the cloud and checkmark beside Settings](public/img/index.png)

*Home with Google Drive sync enabled.*

![C2Tab preferences in light mode](public/img/settings.png)

*Preferences on a fresh browser profile.*

## Use the start page

Type a question or a search term and press Enter. The launcher opens ChatGPT by default. Use the icon beside the search box to switch to Claude, Perplexity, or Google for this visit. To save a default, choose it in **Preferences**. Google receives partial queries for autocomplete as you type. The selected service receives the query you submit.

Type `@` to find a bookmark by name or domain. Click a result or press Enter to open it in the current tab. Type `/` to add a bookmark or open **Preferences**.

C2Tab starts with a built-in bookmark catalog. Add your own links and organize the same catalog. In **Settings → Edit bookmarks**, you can edit links and drag them into order. Choose **Import & organize** to import a bookmark HTML file or review duplicates.

The daily banner shows a featured bookmark and a rotating landscape photo. In **Preferences**, choose one of four palettes and set the appearance to light, dark, or automatic.

## Sync and back up

C2Tab saves bookmarks and preferences in your browser. Select the cloud icon on the home page to connect Google Drive and sync edits across devices. If the linked file disappears or is replaced, sync pauses and your local data stays on this device. To save a separate copy or restore one, use **Export JSON** or **Import JSON** in **Preferences**. [Google Drive sync guide](docs/google-drive-backup.md)

## Organize bookmarks with an AI assistant

In **Settings → Preferences**, select **Copy prompt**. Paste it into Codex or Claude. An assistant in a supported browser can update your bookmarks through WebMCP while C2Tab is open. You can also import a bookmark HTML file the assistant prepares. [Bookmark setup guide](public/agent-integrations/setup.md)

## Development

Use Node.js 22.18 or a later 22.x release. Install the dependencies from `package-lock.json` with npm.

```sh
npm ci
npm run dev
```

Development and production preview both use [http://127.0.0.1:1890/](http://127.0.0.1:1890/).

Run these checks and build the site before committing.

```sh
npm run lint
npm run check:architecture
npm run check:types
npm run build
```

Install the browsers once. Run the browser tests after building the site.

```sh
npx playwright install --only-shell chromium webkit
npm run check:browser
npm run check:browser -- --browser=webkit
```

The tests use port 4173 by default. Set a different `C2TAB_TEST_PORT` for each worktree when running suites in parallel.

To refresh the README screenshots, start Docker and run `npm run screenshots:update`. The command builds the site and captures both screens with a fixed clock, an English locale, and simulated Drive on the home page. CI runs `npm run check:screenshots` with the same Chromium image.

For module ownership, saved data, and test entry points, see the [architecture map](docs/architecture/map.md).

## Credits

- C2Tab is based on [Moon-Web-Start](https://github.com/jic999/moon-web-start).
- The navigation takes inspiration from [0x3](https://0x3.com/).
- The daily banner uses National Park Service photos of [Reflection Lakes](https://www.nps.gov/places/reflection-lakes.htm) and [Mesquite Flat Sand Dunes](https://www.nps.gov/places/mesquite-flat-sand-dunes.htm). C. Augustson took the dunes photo.

## About

Juantu maintains C2Tab under the [MIT License](LICENSE). Report problems or share feedback in [GitHub Issues](https://github.com/hellojuantu/c2tab/issues).

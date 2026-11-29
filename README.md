
# C2Tab

Less noise. More focus.

A minimal start page for the AI era.

[Open C2Tab](https://c2tab.com/)

![C2Tab home page in light mode, with the cloud and checkmark beside Settings](public/img/index.png)

*Home with Google Drive sync enabled.*

![C2Tab preferences in light mode](public/img/settings.png)

*Preferences on a fresh browser profile.*

## Features

- Edit bookmarks or drag them into a new order.
- The launcher starts with ChatGPT. Choose your default in Preferences or use the icon selector to switch to Claude, Perplexity, or Google for this visit. Press Enter to open the selected service with your question.
- Get Google suggestions as you type. Google receives partial queries, and your chosen destination receives the submitted query.
- Type `@` to find a bookmark and attach its link to an AI question. For example, select `@Vercel` and ask how to deploy a static site. Type `/` to add a bookmark or open preferences.
- Switch between the Moon White, Early Spring, Vast Ocean, and Endless Desert palettes. Choose light, dark, or system appearance.
- Browse the default catalog. Switch to your custom catalog to use your own bookmarks and ordering.
- Discover one bookmark a day with a rotating landscape photo.
- Open **Settings → Edit bookmarks → Import & organize** to import a browser bookmark HTML export or review duplicates in your personal catalog.
- By default, C2Tab stores your bookmarks and preferences in your browser. Connect Google Drive to sync edits automatically across devices. If the linked file disappears or is replaced, sync pauses and your local data stays on this device. You can also export or import JSON backups. [Google Drive sync guide](docs/google-drive-backup.md)
  <br>连接 Google Drive 后，书签与偏好设置会在设备间自动同步。如果已关联的云端文件消失或被替换，同步会暂停，本机数据会保留。

## Models and agents

Open **Settings → Preferences** to copy a personalization prompt into Codex or Claude. A compatible AI browser can update the open page through [WebMCP bookmark tools](docs/browser-tools.md). You can also import a bookmark HTML file prepared by your AI.

Run the local model service to preview suggested groups, titles, and tags in the bookmark import tool. [Ollama and OpenAI setup](docs/bookmark-models.md)

## Development

Use Node.js 22.18 or later in the 22.x series. Install dependencies with npm using `package-lock.json`.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:1890/](http://127.0.0.1:1890/) to use the local site. Development and production preview use the same address.

Run lint, the architecture and type checks, and the build before committing.

```sh
npm run lint
npm run check:architecture
npm run check:types
npm run build
```

The browser tests use the production build. Install the browsers once, then run the tests after building.

```sh
npx playwright install --only-shell chromium webkit
npm run check:browser
npm run check:browser -- --browser=webkit
```

Set `C2TAB_TEST_PORT` to a different port in each worktree when running browser suites in parallel. The default is 4173.

The README screenshots use a fixed clock and English locale. The homepage connects to a simulated Google Drive account. With Docker running, use `npm run screenshots:update` to capture both from a production build. CI runs `npm run check:screenshots` with the same Chromium image.

See the [architecture map](docs/architecture/map.md) for module boundaries and data flow.

## Credits

- C2Tab is based on [Moon-Web-Start](https://github.com/jic999/moon-web-start).
- The navigation takes inspiration from [0x3](https://0x3.com/).
- The daily banner uses National Park Service photos of [Reflection Lakes](https://www.nps.gov/places/reflection-lakes.htm) and [Mesquite Flat Sand Dunes](https://www.nps.gov/places/mesquite-flat-sand-dunes.htm). C. Augustson took the dunes photo.

## About

Juantu maintains C2Tab under the [MIT License](LICENSE). Report problems or share feedback in [GitHub Issues](https://github.com/hellojuantu/c2tab/issues).


# C2Tab

Less noise. More focus.

A minimal start page for the AI era.

[Open C2Tab](https://c2tab.com/)

![C2Tab home page in light mode](public/img/index.png)

![C2Tab preferences in light mode](public/img/settings.png)

## Features

- Edit bookmarks or drag them into a new order.
- The launcher starts with ChatGPT. Choose your default in Preferences or use the icon selector to switch to Claude, Perplexity, or Google for this visit. Press Enter to open the selected service with your question.
- Turn on Google autocomplete in Preferences to get suggestions for any destination. Google receives partial queries while autocomplete is on.
- Type `@` to find a bookmark and attach its link to an AI question. For example, select `@Vercel` and ask how to deploy a static site. Type `/` to add a bookmark or open preferences.
- Switch between the Moon White, Early Spring, Vast Ocean, and Endless Desert palettes. Choose light, dark, or system appearance.
- Browse the default catalog. Switch to your custom catalog to use your own bookmarks and ordering.
- Discover one bookmark a day with a rotating landscape photo.
- Open **Settings → Edit bookmarks → Import & organize** to import a browser bookmark HTML export or review duplicates in your personal catalog.
- C2Tab stores your bookmarks and preferences in your browser. Export or import JSON backups or use your own WebDAV server for [encrypted cloud backups](docs/webdav-backup.md).

## Models and agents

The launcher and bookmark tools work without an API key. For model-assisted bookmark organization, run the [local companion](docs/local-companion.md) with Ollama or your own OpenAI credentials. The companion also offers a beta desktop MCP integration for sharing a separate bookmark copy with an agent.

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

See the [architecture map](docs/architecture/map.md) for module boundaries and data flow.

## Credits

- C2Tab is based on [Moon-Web-Start](https://github.com/jic999/moon-web-start).
- The navigation takes inspiration from [0x3](https://0x3.com/).
- The daily banner uses National Park Service photos of [Reflection Lakes](https://www.nps.gov/places/reflection-lakes.htm) and [Mesquite Flat Sand Dunes](https://www.nps.gov/places/mesquite-flat-sand-dunes.htm). C. Augustson took the dunes photo.

## About

Juantu maintains C2Tab under the [MIT License](LICENSE). Report problems or share feedback in [GitHub Issues](https://github.com/hellojuantu/c2tab/issues).

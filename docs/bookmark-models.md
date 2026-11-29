# Organize bookmarks with a model

The bookmark import tool can suggest titles, tags, and groups using Ollama on your computer or your OpenAI account. To enable model suggestions, build the local app with Node.js 22.18 or later.

```sh
npm ci
npm run build
mkdir -p "$HOME/.c2tab"
```

Stop any C2Tab preview using port 1890. Choose a provider below, start its command, and open [the local bookmark import tool](http://127.0.0.1:1890/setting/bookmarks/import).

## Choose a model

For on-device inference, install Ollama and download a model that supports structured output. Start the Ollama daemon with `OLLAMA_NO_CLOUD=1` to disable its cloud features. Set the name of a model you installed, then start C2Tab:

```sh
C2TAB_OLLAMA_MODEL='your-installed-model' node companion/server.mjs \
  --file "$HOME/.c2tab/catalog.sqlite" --provider ollama
```

C2Tab checks the selected model on the loopback Ollama service before submitting selected bookmarks. Cloud model aliases are rejected. [Ollama local settings](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features) · [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs)

For OpenAI, supply your own `OPENAI_API_KEY` in the companion process environment and set `OPENAI_MODEL` to a Responses API model that supports Structured Outputs. Start the companion in the same shell:

```sh
node companion/server.mjs --file "$HOME/.c2tab/catalog.sqlite" --provider openai
```

In the local app, open **Settings → Edit bookmarks → Import & organize** and expand **Organize with a model**. Requesting suggestions sends up to 50 selected bookmark titles, URLs, and IDs to OpenAI. The organizer removes usernames, passwords, query strings, and fragments from URLs. If the provider changes while the page is open, the app shows the new recipient before you can send again. Your provider account pays for the request. The companion requests `store: false` and keeps the key out of browser storage, API responses, catalog exports and the built site. Review suggestions before applying them. [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data) · [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

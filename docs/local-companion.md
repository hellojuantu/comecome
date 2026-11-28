# Local companion

Run the companion when you want C2Tab to use an installed model or share a bookmark catalog with a desktop agent. It serves the built start page at [127.0.0.1:1890](http://127.0.0.1:1890). The hosted site and the local site have separate browser storage. Use the settings export and import controls to bring an existing catalog to the local site.

## Start the app

Use Node.js 22.18 or later. Run these commands from the checkout.

```sh
npm ci
npm run build
mkdir -p "$HOME/.c2tab"
npm run companion -- --file "$HOME/.c2tab/catalog.sqlite"
```

Stop any C2Tab development or preview server using port 1890 first. Keep the SQLite file outside the build directory. The local app starts with model access off and an empty shared catalog.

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

## Connect an MCP client

In the local app, open **Settings → About → Local connections (beta)**. Share the custom catalog you want the MCP client to use. Configure a desktop MCP client that supports the `2025-11-25` protocol to launch Node with the paths to this checkout and the same SQLite file. Use absolute paths, including the Node executable if your desktop client has a different PATH.

```json
{
  "mcpServers": {
    "c2tab": {
      "command": "node",
      "args": [
        "/absolute/path/to/c2tab/companion/mcp.mjs",
        "--file",
        "/absolute/path/to/catalog.sqlite"
      ]
    }
  }
}
```

By default the client can list and search the shared catalog. Add `"--write"` to the end of `args` to let it add bookmarks and move them into groups. Set the client's approval preferences for these tools. An agent can send the bookmarks it reads to its own model according to that client's settings.

The agent works on the shared copy. Review and import its changes from the local app. Concurrent edits that use an old revision fail so each writer can read the latest catalog before trying again. Clear sharing in the local app to revoke access to the stored copy. A client may already have retained results from earlier calls.

MCP uses newline-delimited JSON-RPC over standard input and output. The agent does not need an API key or a listening network port. [MCP stdio specification, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

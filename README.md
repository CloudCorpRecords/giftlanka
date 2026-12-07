# giftlanka

Sri Lanka gift-store catalogue, product and delivery reads. Orders and tracking omitted. giftlanka is a local forwarding client for the hosted MCP service at mcp.kapruka.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`kapruka_list_categories`** — List top-level Kapruka product categories by name with browse URLs. Required: `params`.
- **`kapruka_get_product`** — Fetch full details for a single Kapruka product by its product ID. Required: `params`.
- **`kapruka_search_products`** — Search for products on Kapruka.com by keyword, with optional category filter and pagination. Required: `params`.
- **`kapruka_render_options_card`** — Render 1-4 products as ONE shareable JPEG "menu" card and return its URL. Required: `params`.
- **`kapruka_list_delivery_cities`** — List or search Sri Lankan cities Kapruka delivers to. Required: `params`.
- **`kapruka_check_delivery`** — Check whether Kapruka can deliver to a given city on a given date, and the delivery fee. Required: `params`.
- **`kapruka_gift_countries`** — List the countries Kapruka delivers gifts IN (international gift stores). Required: `params`.
- **`kapruka_gift_country_products`** — List EVERY gift in stock in one country's store (international gifts), grouped by type. Required: `params`.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/giftlanka mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "giftlanka": {
      "command": "npx",
      "args": ["-y", "@reneturcios/giftlanka", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/giftlanka
docker run --rm ghcr.io/cloudcorprecords/giftlanka kapruka_list_categories '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
giftlanka kapruka_list_categories '{"params":"test"}'
giftlanka kapruka_get_product '{"params":"test"}'
giftlanka --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `GIFTLANKA_MCP_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://mcp.kapruka.com/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so giftlanka sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `giftlanka error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The full captured surface is 8 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.

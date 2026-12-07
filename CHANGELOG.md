# Changelog

## 0.1.0 (2026-12-06)

- First release: a forwarding client for the hosted com.kapruka/kapruka-mcp MCP server (v0.9.0). All captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `kapruka_list_categories`, `kapruka_get_product`, `kapruka_search_products`, `kapruka_render_options_card`, `kapruka_list_delivery_cities`, `kapruka_check_delivery`, `kapruka_gift_countries`, `kapruka_gift_country_products` — the full captured surface, 8 of 8 tools.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `giftlanka error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The registry record declares no headers on the remote, so no auth header is ever sent.

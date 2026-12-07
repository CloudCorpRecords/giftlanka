# BUILD REPORT — giftlanka

Clean-room rebuild of `com.kapruka/kapruka-mcp` v0.9.0
(remote-only MCP server at `https://mcp.kapruka.com/mcp`), regenerated
2026-12-06 as a forwarding client for Publish Wave 33 (the
original build tree was deleted by the 2026-11-27 storage
cleanup; this tree was regenerated from the surviving spec
and parity fixture). Package: `@reneturcios/giftlanka`
0.1.0, registry name `io.github.CloudCorpRecords/giftlanka`.

## Surface built

Full surface: **8 of 8 captured tools built**, no omissions.

| Tool | Required fields as served |
|------|---------------------------|
| `kapruka_list_categories` | params |
| `kapruka_get_product` | params |
| `kapruka_search_products` | params |
| `kapruka_render_options_card` | params |
| `kapruka_list_delivery_cities` | params |
| `kapruka_check_delivery` | params |
| `kapruka_gift_countries` | params |
| `kapruka_gift_country_products` | params |

Each served tool carries exactly the keys
`description, inputSchema, name`, exactly as captured. The tool literals
were generated programmatically from
`harness/fixtures/giftlanka-tools.json` by
`publish/wave33-work/gen_wave33.py` (parse + re-serialise,
template substitution into `src/forward.ts`) — never
retyped — and a post-generation check (the
registration-integrity test suite, plus the parity
harness) confirmed the served literals deep-equal the
fixture's 8 tool objects, in order. Tools are
registered via the MCP SDK low-level Server API
(`ListToolsRequestSchema` / `CallToolRequestSchema`
handlers), not McpServer+zod.

## Fixture conflicts

**None.** The spec and the fixture agree on the tools'
names, descriptions, required fields and property shapes.

## Labelled reconstructions (from the spec's Wire section)

- Upstream endpoint pinned: `https://mcp.kapruka.com/mcp`.
- Env override `GIFTLANKA_MCP_URL` — labelled reconstruction.
- The registry record declares NO headers on the remote:
  no auth header is ever sent, under any environment.
  Tests assert that no `Authorization` header (and no
  `X-API-Key` header) is sent with an empty environment,
  with a key-style variable present, and with
  `AUTHORIZATION` / `API_KEY` variables present.
- Error rendering `giftlanka error:` text for upstream
  failures — labelled reconstruction.
- Upstream results pass through verbatim, including
  `isError` and extra fields. tools/call is forwarded as
  streamable-HTTP JSON-RPC: initialize (protocolVersion
  `2025-03-26`) → notifications/initialized → tools/call,
  honouring `Mcp-Session-Id` when issued; plain-JSON and
  SSE replies are both parsed. The forwarding core takes
  an injectable fetch; tests stub the upstream — no live
  network calls in tests.

## Deviations

None beyond the regeneration itself: this tree was rebuilt from the surviving spec + fixture after the 2026-11-27 storage cleanup deleted the original build.

## Lockfile

- Route: generated clean from birth in the build dir with no
  `node_modules` and no pre-existing lockfile:
  `npm install --package-lock-only --ignore-scripts --offline`
  (Route 3), then node_modules populated with `npm ci`.
- Parses as JSON; `name` == `@reneturcios/giftlanka`.
- Package entries: **128**.
- sha256: `d90bcb3f3073a11649be34803a50a3ae938af7e26f3520193e9b5392bb03949a`.

## server.json

- Description exactly: "Sri Lanka gift-store catalogue, product and delivery reads. Orders and tracking omitted." — **88 characters**.
- npm package entry carries `"version": "0.1.0"`; the OCI entry
  (`ghcr.io/cloudcorprecords/giftlanka:0.1.0`) carries **no**
  `version` field. Both entries carry packageArguments
  `[(type: positional, value: mcp)]` and transport stdio.
  Dockerfile (node:20-alpine, both stages) carries the label
  `io.modelcontextprotocol.server.name="io.github.CloudCorpRecords/giftlanka"`.
  Container workflow `IMAGE` is `ghcr.io/cloudcorprecords/giftlanka`
  and its smoke test asserts the server name `giftlanka`.

## Verification (all run 2026-12-06, Publish Wave 33 prep + gates)

1. `npx tsc --noEmit` → exit 0.
2. `npm run build` → exit 0; real `dist/` produced (cli, forward,
   index, mcp, types — .js, .d.ts, .js.map each).
3. `node dist/cli.js --version` → `0.1.0` (covered by the CLI test suite).
4. `npm test` (fixture present) → **53 tests, 53 pass,
   0 fail, 0 skipped** (registration-integrity suite deep-equals the
   served tools/list against the fixture's 8 tools; plus session
   handling/reuse, env override, the no-Authorization-header assertions
   under every environment, verbatim argument forwarding and result
   pass-through including upstream isError, SSE parsing, error
   rendering, MCP-layer validation, and CLI behaviour).
5. In-tree repro (the exact 20 publish files in a scratch tree,
   fixture absent) → 49 pass, 0 fail, exactly
   4 fixture-guard skips.
6. Parity: harness PARTIAL with exactly 8 schema diffs, every one a parameter-description addition; field-by-field strip-proof (live tools/list, descriptions stripped recursively on both sides) deep-equals the fixture -> **PASS-with-approved-deviation (Ruling 1)**, 8/8 tools.
7. Fresh gates: mcpaudit PASS 100/100 grade
   A issues={} (info-only where present);
   mcpvet REVIEW risk 50
   findings ['CAP-ENV-NET', 'CAP-FS-NET'] — the standard pair
   ACCEPTED-WITH-RATIONALE under GATE-POLICY.md (network-API class:
   env evidence is the documented endpoint configuration read in
   src; filesystem and shell evidence solely in test files; network
   is workflow plumbing plus the src fetch to the documented
   upstream).

## Ruling 1 remediation

8 parameter descriptions were added to the served schemas at gate remediation (backup: publish/ruling1-work/W33-giftlanka-backup, byte-verified before editing; the registration deepEqual test compares description-stripped definitions; no type, required, enum or default changed). Parity stands as PASS-with-approved-deviation under GATE-POLICY (Ruling 1, extended fleet-wide 2026-11-15).


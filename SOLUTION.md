# Rules & visual layer: current solution

A layer on top of the GS1 Digital Link Resolver CE v3 (this fork). Brand managers define how scans are routed; the layer compiles those rules into ordinary resolver link records and shows the logic as a node graph. Details and Step 0 findings: [README.rules.md](README.rules.md).

## Principles

- **Standard first.** The layer never creates behaviour the GS1 Digital Link or Conformant Resolver standards disallow.
- **The resolver stays the decision-maker.** Rules are compiled to link records and written through the Data Entry API. Nothing intercepts a request at resolve time.
- **The graph is a view of the rules.** It is generated from the rules and is also an edit surface.
- **Upstream-friendly.** Everything is added as new folders and a compose overlay; upstream code is untouched.

## Architecture

```
browser ──> rules-ui (nginx :8090) ──/rules-api──> rules-service (Flask, SQLite)
                                                        │ publish / status (Data Entry API, Bearer token)
                                                        ▼
 upstream: frontend-proxy :8080 → data-entry (Flask) / web (Flask) → MongoDB (or PostgreSQL)
```

| Component | Role |
|---|---|
| `rules_service/` | Python/Flask, own SQLite DB. Owns tenants, brands, SKUs, qualifiers, rules, links, memberships and publication snapshots. Compiler, conflict check, simulator, publisher. |
| `rules_ui/` | React 19, React Flow, Tailwind v4, shadcn/ui, DuoIcons. Dashboard, rule graph, simulator, editor, publishing. |
| `docker-compose.rules.yml` | Overlay that adds both containers; works with the Mongo or Postgres base file. |
| `.github/workflows/pages-preview.yml` | Read-only static preview on GitHub Pages. |

The layer keeps its own database. It never writes to the resolver's database directly.

## Data model

Tenant (corporation) → Brand → SKU (GTIN, AI 01) → optional qualifiers in the standard's order 22 → 10 → 21.

- **Multi-tenant:** data is isolated per tenant; non-members get 404.
- **Roles:** corporate admin, brand manager, viewer (per tenant and brand).
- **Inheritance:** corporate default → brand → SKU → qualifier. Each level can override; the UI labels where a value comes from.

## Rules engine

- Default link type per brand or SKU (for example `gs1:pip`), language per link (BCP 47) with a fallback language, market per link (ISO 3166-1 alpha-2, stored as `context`), and a final fallback.
- **Fixed narrowing order:** media type → language → market. Shown read-only.
- **Single answer enforced.** Publishing is blocked when an identifier lacks exactly one `gs1:defaultLink`, or when two links can tie after narrowing. With `STRICT_SINGLE_ANSWER=1` (default) a possible 300 for an unlisted language also blocks.
- **Link uniqueness key** follows the resolver: (linktype, hreflang, context).

## Publisher

Compiles rules into v3 documents and writes them through the Data Entry API. It is idempotent (content hash), and detects drift: links edited in the resolver outside the layer are flagged, and overwriting needs an explicit `force`. Statuses: in sync, changes to publish, edited in resolver, missing in resolver, not published.

## Simulator

"Test a scan" takes link type, language, market and identifier, highlights the winning path in the graph and shows the result. It reuses the four steps of `gs1_resolver_how_it_works.html` (read the request, full list asked for?, build the candidates, pick one and redirect). `tests/test_conformance.py` publishes to the live resolver and compares status and `Location` for 336 requests against the simulator.

## UI

Dashboard with a collapsible sidebar, ⌘K palette, light/dark theme and `G`-then-letter shortcuts, in the deck palette (blue `#0000B5`, ink `#0B0B2E`, muted `#5A5F7A`, lines `#D5D8E6`, highlight `#DDE3FF`, accent `#4D4DD0`).

| Page | Status |
|---|---|
| Overview, Rule graph, Scan simulator, Publishing | Live |
| Brands & products (with completeness), Checks | Live |
| Live scan map (embedded, and full-screen signage at `#/livemap/screen`) | Live demo, simulated data |
| Default link types, Languages & markets, Final fallbacks | Placeholder |
| Members & roles, Approvals, Audit log & rollback | Placeholder |
| Bulk import (CSV + images ZIP, per-brand resolver domain) | Live |
| Standards checks, Authentication & SSO | Placeholder |

- **Rule graph:** tree on the left, top-to-bottom auto-layout. Node types: scope, request, link-type decision, language, market, fallback, link, outcome. Inherited values are muted and labelled; overrides are solid; validation badges sit on nodes. Link preview is title and URL, with an extension point for richer previews.
- **Start here:** a product with no links opens a guided setup: explainer on link types and languages, required product page (`gs1:pip`), languages and fallback, then optional recipe, sustainability, certificate, packaging and safety links. Reopen it with the Guide button.
- **Completeness score per GTIN:** product page 40%, 2+ languages 10%, and 10% each for recipes, sustainability, certificates, packaging, safety/allergens. Inherited links count. Brands show the average. Weights live in `rules_ui/src/lib/completeness.js`.
- **Live scan map:** dotted world map, simulated scans of ten Pernod Ricard brands with an illustrated bottle and a country flag, clearly labelled demo. Data in `rules_ui/src/lib/live-demo.js`.
- **GS1 link types as a picker:** a fixed list (`rules_service/src/link_types.py`), enforced by the API and shown as a dropdown. A default type with no link on a product must get one first (add a link or create a page).
- **Page templates:** hosted mobile pages for pip, recipe, certification, sustainability, packaging, ingredients, nutrition, allergen, safety and promotion, saved together with their link. Public at `PUBLIC_BASE_URL/p/<scope>/<type>[/<lang>]`.
- **Phone preview:** in the link form, page builder and the collapsible last step of the Scan simulator; sites that forbid framing show an "Open in a new tab" fallback.
- **Per-brand domains:** the proxy asks the rules-service (`auth_request`) whether `id.brand.com` may serve a GTIN; other brands' GTINs return 404. Done by an nginx config in the overlay; upstream files are untouched.
- **Publish all:** progress bar for everything not live, or for an import batch.

## Hosted preview

GitHub Pages serves a static, read-only build. `rules_service/scripts/preview_snapshot.py` exports the seeded data and the Python engine; the browser runs the real `engine.py`/`graph.py`/`service.py` in Pyodide (self-hosted). Edits and publishing show a read-only message. Build locally with `VITE_BASE=./ VITE_PREVIEW=1 npm run build`.

## Demo data

Nordic Foods Group (brands Fjord Juice and Nordic Bakery) plus a second tenant, Other Corp, to show isolation. Bakery products sit at 0%, 40% and 90% completeness. Set `SEED_DEMO=0` for real use.

## Run and test

```bash
docker compose -f docker-compose.yml -f docker-compose.rules.yml up -d --build
# UI http://localhost:8090 · API http://localhost:8090/rules-api (X-User header) · resolver http://localhost:8080

cd rules_service && PYTHONPATH=src python -m unittest discover -s tests   # 21 tests
cd rules_ui && npm test && npm run build                                   # 6 tests
```

## Planned, not built

Each has a `TODO (coming)` seam in the code and a placeholder page:

1. Authentication and SSO (today an `X-User` header is trusted; do not expose publicly).
2. Draft/publish approval workflow.
3. Audit log and rollback.
4. Scale testing and background import jobs (CSV import itself is live; see `README.rules.md`).
5. GTIN check-digit and other standard validation beyond the publish checks.

Also open from the brief: editing directly on graph nodes (today edits use the side panel), and per-tenant configurable link-type catalogue and score weights.

## Pull requests

#1 rules service and UI, #2 dashboard and live scan map (merged); #3 guided setup, completeness score and Pages preview.

## Editing in the graph
Nodes can be edited in place (link, language, market, default link type). Changes are validated live by a dry-run of the publish checks (`POST .../scopes/<sid>/edit`) and saved only if valid. See README.rules.md.

## QR codes
Per-product GS1 Digital Link QR codes (qr-code-styling, rounded dots in a circle by default), corporate and brand style guidelines (`settings.qr`, validated against GS1-style readability rules in `qr.py` / `lib/qr.js`), exports to SVG, PNG and printable PDF, and a brand overview page. Serialised codes are planned. See README.rules.md.

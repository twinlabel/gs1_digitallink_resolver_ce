# Rules and Visual Layer

A layer on top of GS1 Resolver CE v3. Brand managers define routing rules. These are compiled into ordinary resolver link records and published through the Data Entry API. The rules are shown as a node graph. The resolver stays the decision-maker, and nothing intercepts requests at resolve time.

## Run

```bash
docker compose -f docker-compose.yml -f docker-compose.rules.yml up -d --build
```

- Rules UI: http://localhost:8090 (demo users are in the header dropdown)
- Rules API: http://localhost:8090/rules-api (send an `X-User: <email>` header)
- Resolver: http://localhost:8080 (unchanged)

Tests:

```bash
cd rules_service && PYTHONPATH=src python -m unittest discover -s tests   # compiler, conflicts, simulator, API, drift, live conformance
cd rules_ui && npm test && npm run build
```

The conformance test (`tests/test_conformance.py`) publishes a compiled document to the live resolver. It compares status and `Location` for 336 requests against the simulator, and it skips if the resolver is down.

## Architecture

| Component | Tech | Role |
|---|---|---|
| `rules_service/` | Python 3.12, Flask, SQLite (own DB) | Rules source of truth, inheritance, compiler, conflict check, simulator, graph builder, publisher |
| `rules_ui/` | React 18, React Flow (`@xyflow/react`), dagre | Tree, graph, simulator, editor, publish and drift view |
| upstream services | unchanged | Data Entry (writes), Web (resolves), MongoDB, NGINX |

`docker-compose.rules.yml` is an overlay, so upstream files stay untouched. The only upstream edit is the removal of a duplicate `pymongo==4.16.0` line in two `requirements.txt` files, which broke the build.

Modules in `rules_service/src`:

- `engine.py`: pure logic. It holds a port of the resolver's matching cascade, inheritance with origin, the compiler, the single-answer validation and the simulator.
- `store.py`: SQLite (tenants, memberships, scopes, links, publications).
- `graph.py`: scope → request → link type → language → market → link → outcome graph, with badges and the highlighted path.
- `publisher.py`: idempotent publish and drift detection.
- `main.py`: HTTP API. `X-User` is an auth stub. Roles are corporate_admin, brand_manager and viewer. Tenants are strictly isolated, and non-members get 404.

Hierarchy: tenant → brand → SKU (GTIN, 14 digits) → qualifiers (22 → 10 → 21). Rules and links inherit downward and can be overridden at each level. The UI shows the origin of every value (muted means inherited, solid means set here).

### Compiler and publisher

- Each SKU and qualifier entry is compiled into a linkset entry with links ordered so that the resolver's cascade picks the intended one. Market-less links come first, then market-specific ones, then the `und` catch-all last, which becomes `defaultLink`. Inherited links are copied into qualifier entries.
- Publish computes a content hash and skips if it is unchanged and the live document matches. Otherwise it does DELETE `/api/01/<gtin>` followed by POST `/api/new`. Upstream POST appends links, so it is not idempotent by itself.
- Drift means the live normalised entries differ from the stored publication snapshot. Publish is blocked on drift unless forced, and the UI offers "Overwrite outside edits".
- Publish is all-or-nothing and returns 422 when a blocking issue exists.

### Single answer check

Blocking errors (`no-default-linktype`, `no-default-link`, `no-fallback`, `tie`, `ambiguous-qualifiers`) are limited to the configured space, which means the configured languages plus no header, and the configured markets plus none. Warnings are `unlisted` and `market-leak`. By default (`STRICT_SINGLE_ANSWER=1`) warnings block publishing too; set it to `0` to only warn.

## Step 0 findings

**Services (matches upstream).** Four containers on `resolver-internal-network`:

- `data-entry-service`: Flask and flask-restx, port 3000.
- `web-service`: Flask and flask-restx, port 4000.
- `frontend-proxy-service`: NGINX, port 8080. It sends `/api/*` to data entry and everything else to web.
- `database-service`: MongoDB 7 (`resolver_ce.gs1resolver`).

The repo also has `docker-compose.postgres.yml` (`DB_BACKEND=postgres`). Both services are Python 3.12. Data Entry also bundles a Node `gs1-digitallink-toolkit` for syntax validation. The new service uses Python, not Node, to match the repo.

**API.** Swagger is at `/api/docs`. Endpoints: POST `/api/new`, and GET, PUT and DELETE `/api/<ai>/<value>`. Auth is `Authorization: Bearer <SESSION_TOKEN>`.

**Linkset storage.** Documents are keyed `01_<gtin>`.

- Links are stored under full vocabulary URIs such as `https://gs1.org/voc/pip`.
- Language is stored as `hreflang`, a list.
- Context is stored as a plain list of strings, for example `["SE"]`. It is matched against the `?context=` query parameter (case-insensitive key).
- Defaults are stored as `https://gs1.org/voc/defaultLink`. It is built from the last link whose type equals `defaultLinktype`.

**To-verify answers.**

- *Country code:* stored as a plain string in `context`. Browsers don't send `?context=`, so something in front of the resolver has to add it. CE v3 has no country detection.
- *Qualifier entity with no link of its own:* the resolver does not fall back to GTIN-level links. It returns a 200 with a nested 404 list, or HTTP 500 (an upstream bug). The compiler therefore copies inherited links into each qualifier entry. Nested qualifier entries such as `[22]` and `[22,10]` are ambiguous, because any qualifier in the path matches, so this is blocked.

**Other quirks (verified live).**

- Language matching is exact. `sv-SE` and `sv` are distinct, and quality values are stripped.
- Language-only matching returns the first document matching the language, regardless of context.
- A visitor whose language is unconfigured gets 300 when a link type has two or more links. The compiler cannot prevent this, so it is reported as an `unlisted` warning.
- Market is only a preference, so a market-specific link can leak to other markets (`market-leak`).
- Requests without an `Accept` header can cause a 400. The simulator assumes `text/html`.
- The resolver appends the request query string to the redirect.

## Assumptions

- The fork matches upstream v3.0 (confirmed by reading the code and running it).
- The layer keeps its own SQLite database and never writes to MongoDB directly.
- `gs1_resolver_how_it_works.html` is not in the repo. The four-step wording from the brief is used in the simulator.
- GTINs are unique across tenants because the resolver namespace is shared.

## Dashboard (rules-ui)

The UI is a dashboard shell built with React 19, Tailwind v4 and shadcn/ui (new-york, Radix), with a collapsible sidebar, a ⌘K command palette, light/dark themes and `G`-then-letter shortcuts.

| Group | Pages |
|---|---|
| Workspace | Overview, Rule graph, Scan simulator, Live scan map, Publishing (live) |
| Catalogue | Brands & products, Checks (live) |
| Rule library | Default link types, Languages & markets, Final fallbacks (placeholder) |
| Governance | Members & roles, Approvals, Audit log & rollback (placeholder) |
| Admin | Bulk import (live); Standards checks, Authentication & SSO (placeholder) |

Placeholder pages are marked "Soon" in the sidebar and list what is planned; they match the `TODO (coming)` items above. Browse the searchable brand catalogue on Overview or in the studio (use **Browse catalogue** on smaller screens). The rule graph reads left to right and zooms to the winning path after a test scan. Hide the inspector for more canvas space.

Live scan map: a demo with simulated scans (no real data) of ten Pernod Ricard brands on a dotted world map. Bottles are SVG illustrations, flags come from `country-flag-icons`. `#/livemap` runs inside the dashboard; `#/livemap/screen` is a chromeless full-screen view for digital signage (Esc returns). Data lives in `src/lib/live-demo.js`.

Guided setup ("Start here"): a product with no links opens a step-by-step view instead of an empty graph (Start here → Product page → Languages → More links → Done); it can be reopened from the **Guide** button in the graph header. It explains GS1 link types and language support, requires one `gs1:pip` product page, then offers recipes, sustainability, certificates, packaging, safety/allergens plus unscored ideas (instructions, support, product registration). It writes normal links, so they appear in the graph. Code: `components/start-here.jsx`.

Completeness score (per GTIN): product page 40%, product page in 2+ languages 10%, and 10% each for recipes, sustainability, certificates, packaging, safety/allergens, up to 100%. Inherited links count and are labelled with their origin; a brand shows the average of its products. Shown on Brands & products and in the graph header. Weights and types live in `src/lib/completeness.js` (tested in `src/completeness.test.mjs`). Demo products at 0%, 40% and 90% are seeded under the Nordic Bakery brand (`rules_service/src/seed.py`).

Bulk import (`#/import`, `G I`): upload a products CSV and optionally a ZIP of images, set a resolver domain per brand, review a dry run, then import. Backend: `rules_service/src/importer.py`, `POST /rules-api/tenants/<tid>/import` (multipart: `csv`, `images`, `domains`, `create_brands`, `apply`; without `apply` it is a dry run).

- Required columns: `gtin`, `title`, `brand`. Optional: description, category, net content, country of origin, price, currency, internal SKU, `pip_url`, `image_url` (a file name in the ZIP).
- GTINs of 8, 12 or 13 digits are zero-padded to GTIN-14. A wrong GTIN check digit is an error (the row is skipped and the expected digit is shown); the same check runs when adding a product in the UI. A GTIN owned by another tenant is an error. Re-importing the same GTIN under the same brand updates it.
- `pip_url` becomes a `gs1:pip` link. It is language-neutral (no language, no market): an English-only link leaves other languages with a 300 choice, which strict mode (`STRICT_SINGLE_ANSWER=1`) blocks at publish.
- The CSV's `gs1_digital_link` column is ignored; the layer generates it as `https://<brand domain>/01/<gtin>[/22/..][/10/..][/21/..]`.
- Brand domain: `settings.domain` on the brand scope (a bare host name such as `id.brand.com`, validated, not DNS-checked). It only generates and shows Digital Links; publishing still goes through the one Data Entry API.
- Images are stored in the rules-service (`images` table) and served by `GET .../scopes/<sid>/image`; PNG, JPEG and WebP only, 2 MB each. Limits: 2000 rows, 60 MB unpacked ZIP, 70 MB request (also set in `rules_ui/nginx.conf`).
- Demo: tenant "Retail Test Group" (user `admin@retail.example`, "Rita Retail" in the UI) is seeded empty for trying the import.

GS1 link types are a fixed list, not free text (`rules_service/src/link_types.py`, served as `linkTypes` by `/rules-api/meta`; the API rejects other values). The UI uses a dropdown everywhere (rules, link form, simulator). On a product or qualifier, choosing a default type that has no link yet is held back with a prompt to add a link or create a page; it is saved once that link exists. The link names are taken from the GS1 Web Vocabulary as given by the product owner and should be checked against ref.gs1.org.

Page templates: for information the brand's own site lacks, a brand manager can create a hosted mobile page from a template (pip, recipeInfo, certificationInfo, sustainabilityInfo, packagingInfo, ingredientsInfo, nutritionalInfo, allergenInfo, safetyInfo, promotion). Code: `src/templates.py` (fields, validation, script-free HTML-escaped renderer), UI `components/page-builder.jsx`. Saving upserts the page and a matching link in one step (same key: scope, link type, language). Pages are public at `PUBLIC_BASE_URL/p/<scope id>/<type>[/<lang>]`, served by the rules-service (nginx proxies `/p/`). Set `PUBLIC_BASE_URL` (default `http://localhost:8090`) to the real public address in a deployment.

Phone preview: `components/phone-preview.jsx` shows a URL or template in a phone frame, in the link form (eye button), the page builder and the last step of the Scan simulator (collapsible). Many sites forbid framing; `GET /rules-api/preview-check?url=` reads `X-Frame-Options`/CSP `frame-ancestors` (with an SSRF guard) and the UI then shows "Open in a new tab" instead of a blank frame. Our own pages are always framable. In the static GitHub Pages preview there is no backend, so page creation and the check are unavailable.

Qualifier levels (22 → 10 → 21): add them from the tree (`Add batch / serial`; the dialog only offers levels allowed below the selected one) or import them. CSV rows with `variant` (AI 22), `batch` (AI 10) and/or `serial` (AI 21) become qualifier levels under the product with that GTIN (which must exist or be in the same file); the row's `pip_url` is the pip link of that level, `title` is optional. Values are 1-20 characters from letters, digits, `-`, `.`, `_` (a safe subset of the GS1 character set; checked in `service.validate_qualifier`). Publishing a product publishes its qualifier levels too. Standards checks beyond this (full Digital Link syntax) remain the Data Entry API's GS1 toolkit job at publish time.

Domain-aware resolving: a brand's resolver domain is unique across tenants. In the overlay, `docker-compose.rules.yml` mounts `rules_service/proxy/nginx.conf` over the frontend proxy's config (upstream's file is untouched). It adds an nginx `auth_request` to every resolve request, which calls `GET /rules-api/internal/domain-gate` with the host and URI. If the host is a brand domain and the `/01/<gtin>` belongs to another brand, the answer is 404; other hosts and paths pass unchanged. If the rules-service is down, resolving continues unchecked (the resolver never depends on the layer). Qualifier paths are checked on the GTIN. Try it with `curl -H "Host: id.brand.com" localhost:8080/01/<gtin>`; the domain must reach the proxy with that Host header in a real deployment.

Publish all: `components/batch-publish.jsx` publishes products one at a time with a progress bar (Publishing page: everything not live; Bulk import result: that batch, via the `sku_id` on each report row). Each product is all-or-nothing; products failing checks are counted as blocked and the rest still go live.

Icons: the DuoIcons set (`@duo-icons/react`, requires React 19). It has no arrows, chevrons or search glyphs, so those few utility icons come from `lucide-react`. The shadcn components in `src/components/ui` were copied from the shadcn registry sources.

## TODO (coming)

Marked in the code as `TODO (coming)`:

- Authentication and SSO (`main.py`, `api.js`)
- Draft/publish approval workflow (`publisher.py`)
- Audit log and rollback (`publisher.py`)
- Scale testing and background import jobs with progress (`importer.py`)
- GTIN check-digit and other standard validation (`service.py`)
- Richer link previews (extension point in `graph.py` and `nodes.jsx`)

## Editing in the graph

Users who can edit see small **Edit** buttons on nodes:

- **Link node**: change title, URL, language and market, or delete the link. Editing an inherited link creates an override at this level.
- **Language / market node**: change the code on every link of this level beneath it.
- **Link type node**: **Make default** sets the default link type.

While you type, the change is dry-run through `POST /rules-api/tenants/<tid>/scopes/<sid>/edit` (`{ops, dryRun}`) and the publish checks that would result are shown in the editor. Without `dryRun` the changes are validated together and then written.

## QR codes

The **QR codes** page (and the **QR** tab in the Rule graph) makes GS1 Digital Link QR codes for products, batches and serials. The code holds the Digital Link generated from the brand's resolver domain (`https://id.brand.com/01/<gtin>`), so a scan goes through the resolver. Codes are drawn in the browser with [`qr-code-styling`](https://github.com/kozakdenys/qr-code-styling); nothing about the image is stored, only guidelines.

- **Default look**: rounded dots, rounded corner squares, inside a circle (the circle fully encloses the quiet zone, so the corners stay empty).
- **Border**: the circle's width is adjustable (1 to 8 modules). "Fill with the dot style" decorates the band between the quiet zone and the circle with modules in the chosen dot shape (in the circle colour). The white quiet zone around the code is never touched.
- **GS1 rules checked** (`rules_ui/src/lib/qr.js`, repeated on the server in `rules_service/src/qr.py`): dark code on a light background, contrast of at least 4.5:1, quiet zone of 4 modules, error correction M or higher. A style that breaks these cannot be saved or exported. A print-size hint warns when one square would print under 0.4 mm. These are practical rules, not a certification: check printed codes with a scanner or verifier.
- **Guidelines**: a corporate admin sets a corporate guideline (optionally *mandatory*), a brand manager can set a brand guideline when it is not mandatory. Stored in the tenant/brand `settings.qr` through `PATCH .../scopes/<sid>` (`{"settings": {"qr": {"style": {...}, "enforce": true}}}`; `null` removes it). Products follow the guideline; with none (or a non-mandatory one) they can be designed freely.
- **Export**: SVG, PNG, and a printable A4 PDF (one code, or a sheet of every product of a brand).
- **Coming next**: unique, serialised codes (one per item).

## Getting started in the dashboard

Open **Get started** from Overview or the sidebar. Answer **Yes** to try an activity or **No, skip** to move on. The guide offers a demo scan, catalogue import or manual creation, corporate QR guidelines, Digital Link setup, scan testing and publishing review according to your permissions. Returning to the guide resumes the current question for your user and tenant in this browser. Answering a question never publishes a product.

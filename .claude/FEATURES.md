# {{PROJECT_NAME}} — Features

Source of truth for "what features exist + their status + test coverage."
Lives at `.claude/FEATURES.md`. Hand-maintained.

**Conventions the plugin reads:**
- Each feature is an H3 entry with required line-keyed fields (see schema below).
- 4 H2 sections group entries by status: `Shipped` / `WIP` / `Planned` / `Archived`.
- `/fullstack-skill-pack:next-step` flags WIP entries with empty `Tests:` as P1.
- `/fullstack-skill-pack:features-compact` condenses Archived (always) and
  Shipped older than 60 days (configurable) into one-liners and moves the
  full body to `.claude/FEATURES_ARCHIVE.md`.
- `aid-feature-untracked` (off-by-default) nudges when feature code is
  edited but the matching entry's `Since:` date hasn't been touched.
- Tag any entry with `<!-- DO NOT COMPACT -->` to exempt it from compaction.

**Schema** (strict — `/features-compact --lint` rejects malformed entries):

```
### <slug>: <Title>  [STATUS: WIP]  [OWNER: frontend|backend|full-stack]
- Paths: <comma-separated repo-relative paths or prefixes>
- Tests: <comma-separated TEST_CASES.md anchors and/or spec file paths>
- Routes: </path/a>, </path/b>           (optional)
- Auth: public | authenticated | admin | role:<name>   (optional)
- Depends-on: <slug-a>, <slug-b>          (optional)
- Since: YYYY-MM-DD   Shipped: —   Archived: —
- Summary: one sentence describing what this feature does.
<!-- DO NOT COMPACT -->   (optional)
```

Slugs MUST be `[a-z0-9-]` (ASCII). Titles + summaries support full UTF-8.
Paths ending in `/` are prefix matches; without `/` are exact-file matches.
`OWNER` accepts comma-separated values for cross-cutting features.

**Optional fields (strictly additive — pre-existing entries without them
parse and lint unchanged):**
- `Routes:` — comma-separated URL paths the feature owns. Each value MUST
  start with `/`. Used by `/test-plan` to surface Playwright targets.
- `Auth:` — one of `public`, `authenticated`, `admin`, or `role:<name>`.
  Used by `/test-plan` to emit a setup-note ("requires authenticated").
- `Depends-on:` — comma-separated slugs that exist in this same FEATURES.md.
  Used by `/test-plan` for transitive scoping (depth-2 cap): if you change
  feature X, features that depend on X also get tested.

---

## Shipped

<!-- Add an H3 entry per shipped feature. Example (delete the comment marker
     when you populate the first real entry):

### auth: Sign-in / Sign-out  [STATUS: Shipped]  [OWNER: full-stack]
- Paths: frontend/src/features/auth/, cloudflare/server/services/auth.ts
- Tests: TEST_CASES.md#auth-login, frontend/tests/auth.spec.ts
- Routes: /login, /signup
- Auth: public
- Depends-on:
- Since: 2026-04-01   Shipped: 2026-04-05   Archived: —
- Summary: Email + password sign-in via Supabase Auth, sign-out clears session.
-->

## WIP

### corridor-heatmap: corridor-heatmap  [STATUS: WIP]  [OWNER: full-stack]
- Paths: backend/routing/services/heatmap.py,frontend/src/entities/trip/model/heatmap.ts,frontend/src/widgets/route-map/
- Tests: backend/tests/test_heatmap.py,frontend/e2e/trip.spec.ts,frontend/e2e/smoothness.spec.ts
- Summary: Corridor weather-risk heatmap with 0-48 h slider and departure advisor

### route-map-ui: route-map-ui  [STATUS: WIP]  [OWNER: full-stack]
- Paths: frontend/src/
- Tests: frontend/e2e/trip.spec.ts,frontend/e2e/drive.spec.ts,frontend/e2e/smoothness.spec.ts
- Summary: Trip form, map with routes and checkpoints, route cards and recommendation

### trip-planning-api: trip-planning-api  [STATUS: WIP]  [OWNER: full-stack]
- Paths: backend/routing/
- Tests: backend/tests/test_api.py,backend/tests/test_adapters.py,backend/tests/test_sampling.py
- Summary: POST trips + geocode API (stateless, no database): routes, checkpoints at ETA, weather, security layer

### risk-engine: risk-engine  [STATUS: WIP]  [OWNER: full-stack]
- Paths: backend/routing/domain/risk.py,backend/routing/domain/recommend.py
- Tests: backend/tests/test_risk.py,backend/tests/test_recommend.py
- Summary: Pure risk levels, load rules and route ranking from the brief

<!-- Active development. Empty Tests: field flagged as P1 by /next-step. -->

## Planned

<!-- Not started yet. No Paths: required until work begins. -->

## Archived

<!-- Removed features. /features-compact will collapse these to one-liners
     and move detail to FEATURES_ARCHIVE.md. -->

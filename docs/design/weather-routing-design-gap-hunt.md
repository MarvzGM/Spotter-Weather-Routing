# Gap-hunt — weather-routing design (2026-12-11, one Explore read)

## Repo contradicts design
- Token file: design said `shared/config/tokens.ts`; repo has `shared/styles/tokens.css` (registered) → design fixed; MUI reads CSS vars. Starter prefix `--km-` to be renamed.
- ARCHITECTURE.md is a placeholder; FEATURES.md has `{{PROJECT_NAME}}`, a template `auth` entry, overlapping paths.
- `backend/.env` has only the TomTom key; no DATABASE_URL / Redis URL; no `.env.example`.
- Stale: plan says 1.2 h used (now 2.8 h); routing research says "Decision pending".

## Design goals with no plan task
S3 rules dialog; checkpoint list; "Leave later?" tip UI; all-No-Travel banner, rate-limited state, loading text; truck marker;
S2 summary line / forecast note / 404; phone sheet + breakpoint; SCREEN_RULES.md + boards + per-board checks; ~500-point criterion.

## Design vs plan disagree
Size (full vs feature); folders (widgets vs features); breakpoint untested (only 390/1280); headers owner (CSP vs X-Frame-Options at Vercel); design §7 depends on the pending plan.

## Check first (unverified)
1. Open-Meteo budget: one uncached plan ≈ 650 locations > 600/min; 10,000/day ≈ 15 plans; URL length; gusts null at day 13–15.
2. Vercel Python: bundle size, Hobby duration, 4.5 MB response cap, cold start, region, migrations on Neon.
3. Measure a real 3-route response and `result` row size.
4. MUI + react-leaflet first-load chunk < 500 KB.
5. MUI theme fed from tokens.css (cssVariables) in light + dark.
6. TomTom: request counting, autocomplete call volume, 3 routes on short/long trips.
7. Neon wake time, Upstash command budget, `x-real-ip` spoofing.
8. CARTO tile terms + attribution.
9. HOS: 30-min + 10-h breaks only, 14-h window ignored — state in README.

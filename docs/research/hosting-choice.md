# Hosting choice (researched 2026-12-11 with the web-scraper skill)

Need: free, no credit card, fast first load (40% of the grade is UI smoothness), runs Django.

| Option | Free? | Wake-up after idle | Notes / source |
|---|---|---|---|
| **Vercel Hobby** (React + Django in one project) | Yes, no card | Serverless; cold-start cut by bytecode caching + pre-warming on production | Detects Django, runs `collectstatic`, serves static from its CDN ([django](https://vercel.com/docs/frameworks/full-stack/django), [fluid compute](https://vercel.com/docs/fluid-compute)); functions 2 GB / 1 vCPU, 300 s max ([limits](https://vercel.com/docs/limits)); Neon + Upstash install from its Marketplace and set the env vars ([neon](https://vercel.com/marketplace/neon), [upstash](https://vercel.com/marketplace/upstash)) — **pick** |
| Render Free | Yes | Sleeps after 15 min; "takes about one minute" to wake ([free](https://render.com/docs/free)) | Too slow for a reviewer's first click |
| Koyeb Free | Yes | Sleeps after 1 h; deep-sleep cold start 1–5 s ([scale-to-zero](https://www.koyeb.com/docs/run-and-scale/scale-to-zero)) | Small free instance; runner-up |
| Railway Free | $5 usage/month, no card; "services that sleep when idle" ([free plan](https://docs.railway.com/reference/pricing/free-trial)) | Sleeps | Stops when the $5 runs out |
| Google Cloud Run | 2M requests/month free ([pricing](https://cloud.google.com/run/pricing)) | 1–3 s | Needs a billing account (card) |
| Fly.io | Free plan, $5 usage/month ([pricing](https://fly.io/docs/about/pricing/)) | Machines stop when idle | Card on signup |
| PythonAnywhere Beginner | Yes | Always on | Outbound internet only to an allowlist ([403 page](https://help.pythonanywhere.com/pages/403ForbiddenError/)) — TomTom/Open-Meteo risk |
| Oracle Always Free VM | Yes (4 ARM cores / 24 GB) | Always on | Card on signup, we run the server ourselves, idle VMs may be reclaimed ([docs](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)) |
| Cloudflare Python Workers | Free plan CPU too small for our weather math; $5/month plan | None | Django support only GA since Sep 2026 |

Data: Neon free — "no time limits and no credit card", 1 GB storage, scales to zero ([pricing](https://neon.com/pricing)).
Cache / rate limits: Upstash Redis free — 250 MB, 500K commands/month ([pricing](https://upstash.com/pricing/redis)).

Decision proposed: **Vercel (frontend + Django API, same address) + Neon Postgres + Upstash Redis**, all free, no card.

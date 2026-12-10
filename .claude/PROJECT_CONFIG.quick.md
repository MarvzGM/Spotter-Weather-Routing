# {{PROJECT_NAME}} — Quick Reference

One-page quick-ref for this project. Lives at `.claude/PROJECT_CONFIG.quick.md`.
Seeded by `/fullstack-skill-pack:setup`; update when any line changes.

**Purpose:** the model reads this first to orient on a project without paying
the cost of loading every domain PROJECT_CONFIG.md. If a detail isn't
summarized here, follow the pointer to the full file.

---

## Stack

- **Profile:** {{STACK_PROFILE}}  (react-vite-supabase-cloudflare | shopify-liquid | generic-fullstack)
- **Key tech:** {{KEY_TECH_SUMMARY}}
- **Main entry points:** {{ENTRY_POINTS}}

## Where things live

| Concern | Path |
|---------|------|
| Frontend | {{FRONTEND_PATH}} |
| Backend | {{BACKEND_PATH}} |
| DB migrations | {{MIGRATIONS_PATH}} |
| Tests | {{TESTS_PATH}} |
| Screenshots | {{SCREENSHOTS_PATH}} |

## Common commands

```bash
# Dev
{{DEV_COMMAND}}

# Build
{{BUILD_COMMAND}}

# Test (always headed for Playwright)
{{TEST_COMMAND}}
```

## Pointers to full configs

- Architecture: `.claude/project-skills/fullstack-skill-pack/architecture/PROJECT_CONFIG.md`
- Frontend:     `.claude/project-skills/fullstack-skill-pack/frontend-design/PROJECT_CONFIG.md`
- Backend:      `.claude/project-skills/fullstack-skill-pack/backend-optimization/PROJECT_CONFIG.md`
- Testing:      `.claude/project-skills/fullstack-skill-pack/testing/PROJECT_CONFIG.md`
- Known races:  `.claude/KnownRaces.md`

## Hot topics / gotchas

Short list of things that trip people up in this project. Keep to 3–5 lines.

- {{GOTCHA_1}}
- {{GOTCHA_2}}
- {{GOTCHA_3}}

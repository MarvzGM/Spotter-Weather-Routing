# {{PROJECT_NAME}} — Project Test Configuration

Project-specific test setup. Referenced by `SKILL.md` (the reusable framework).

---

## Tech Stack
| Layer | Technology |
|-------|-----------|
| Frontend | {{FRONTEND_TECH}} |
| State | {{STATE_MANAGEMENT}} |
| Backend | {{BACKEND_TECH}} |
| Auth | {{AUTH_TECH}} |
| Database | {{DB_TECH}} |
| Hosting | {{HOSTING_TECH}} |

## Environments

### Local Dev (primary testing environment)
| Service | URL | Notes |
|---------|-----|-------|
| Frontend | {{FRONTEND_URL}} | {{FRONTEND_START_CMD}} |
| Backend | {{BACKEND_URL}} | {{BACKEND_START_CMD}} |
| Database | {{DB_URL}} | {{DB_START_CMD}} |

### Production (READ ONLY — never modify)
| Service | URL |
|---------|-----|
| App | {{PROD_URL}} |

## Test Accounts

### Local Dev
| Role | Email | Password | Status |
|------|-------|----------|--------|
| Admin | {{ADMIN_EMAIL}} | {{ADMIN_PASSWORD}} | Active |
| Member | {{MEMBER_EMAIL}} | {{MEMBER_PASSWORD}} | Active |

## Test Commands

```bash
# Linting
{{LINT_COMMAND}}

# E2E Tests
{{E2E_COMMAND}}

# Performance / Bundle
{{PERF_COMMAND}}
```

## Test Tools
<!-- Document available test tools (Playwright MCP, screenshot scripts, etc.) -->

## Critical User Flows

### Per Role
<!-- Document critical flows per user role -->

### Negative Paths
<!-- Document error/edge case flows -->

## Config Files
| File | Purpose |
|------|---------|
<!-- List test-related config files -->

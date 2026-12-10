# {{PROJECT_NAME}} — Backend Optimization Config

Project-specific platform limits, entity references, caching rules, and architecture notes. This file extends the generic SKILL.md framework.

## Platform & Limits

### {{PLATFORM_1}} ({{PLATFORM_1_TYPE}})
<!-- Document platform-specific limits -->
- Storage: {{STORAGE_LIMIT}}
- API calls: {{API_LIMIT}}
- CPU per request: {{CPU_LIMIT}}

### {{PLATFORM_2}} ({{PLATFORM_2_TYPE}})
<!-- Document additional platform limits -->

## Architecture

### Backend Structure
```
{{BACKEND_STRUCTURE}}
```

### Entry Point
- `{{ENTRY_POINT}}` — routing, CORS, security, auth middleware

### Error Handling
<!-- Document error handling patterns -->

## Caching — What's Cacheable

### Reference Data (Cache-Control: public, max-age=300)
<!-- List cacheable reference data -->

### Transactional Data (Cache-Control: no-store)
<!-- List transactional data that must not be cached -->

## Entity Examples

| Generic Concept | {{PROJECT_NAME}} Entity |
|----------------|-------------------------|
| Users | {{USER_ENTITY}} |
| Items | {{ITEM_ENTITY}} |
| Categories | {{CATEGORY_ENTITY}} |
| Reference data | {{REFERENCE_DATA}} |
| Transactional data | {{TRANSACTIONAL_DATA}} |

## Performance Targets

| Metric | Target | Action if exceeded |
|--------|--------|--------------------|
| Page load (DOM ready) | <{{PAGE_LOAD_TARGET}}ms | Profile rendering, check blocking resources |
| API response (warm) | <{{API_TARGET}}ms | Check queries (N+1?), add indexes |
| Largest JS chunk | <500KB | Code-split, lazy routes |

## Migration Notes
<!-- Document planned structural changes -->

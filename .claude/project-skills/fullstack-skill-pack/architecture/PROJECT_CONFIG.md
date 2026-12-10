# {{PROJECT_NAME}} — Project Architecture Configuration

Project-specific architecture hygiene reference. Loaded alongside the
reusable `skills/architecture/SKILL.md` whenever that skill fires.

Fills the audit gap: previously only `frontend-design`, `backend-optimization`,
and `testing` had PROJECT_CONFIG scaffolds; architecture now has one too.

---

## Layering (FSD or equivalent)

Describe the layer boundaries the project enforces and which imports are
legal across them. Example shape:

| Layer | Purpose | May import from |
|-------|---------|-----------------|
| {{LAYER_1}} | {{LAYER_1_PURPOSE}} | {{LAYER_1_IMPORTS}} |
| {{LAYER_2}} | {{LAYER_2_PURPOSE}} | {{LAYER_2_IMPORTS}} |
| {{LAYER_3}} | {{LAYER_3_PURPOSE}} | {{LAYER_3_IMPORTS}} |

## Directory map

| Path | Role | Rules |
|------|------|-------|
| {{DIR_1}} | {{DIR_1_ROLE}} | {{DIR_1_RULES}} |
| {{DIR_2}} | {{DIR_2_ROLE}} | {{DIR_2_RULES}} |

## Forbidden patterns

List of concrete anti-patterns that should trigger a refactor when spotted.
Example:

- Services calling Supabase directly (must go through a repository).
- Components importing from `app/` (violates FSD layer order).
- {{FORBIDDEN_PATTERN_3}}

## Canonical examples

Point to one or two files that exemplify the right way to structure each
layer. New work should mirror these.

- {{CANONICAL_FILE_1}} — {{CANONICAL_REASON_1}}
- {{CANONICAL_FILE_2}} — {{CANONICAL_REASON_2}}

## Known architectural debt (do not expand)

Track areas where we knowingly violate the rules and the reason. New code
should not follow these patterns.

- {{DEBT_ITEM_1}} — {{DEBT_REASON_1}} — {{DEBT_PLANNED_FIX_1}}

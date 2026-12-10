# {{PROJECT_NAME}} — Milestones

Single source of truth for "what's done, what's in-flight, what's next."
Every milestone should be closeable (has a completion criterion) and owned
(the work that moves it forward is visible here).

**How to use this file:**
- One H2 per milestone. Add a status tag: `COMPLETE`, `IN PROGRESS`, `PLANNED`, `PAUSED`.
- Inside each milestone, break into phases (H3). Phases are the unit of ship.
- A phase is not closed until the user confirms it is.
- Always prefer updating an existing phase over adding a new milestone.

**Conventions the plugin reads:**
- This file lives at `.claude/MILESTONES.md` (plugin-owned artifact location).
- `/fullstack-skill-pack:next-step` reads the latest IN PROGRESS phase to
  scope its recommendations. Keep the most recent H3 near the top of the
  IN PROGRESS milestone up to date.
- The plugin warns if `.claude/MILESTONES.md` hasn't been touched in >30 days
  while other files are changing — a stale milestones doc is a symptom.
- Completed milestones can be compacted via
  `/fullstack-skill-pack:milestones-compact` (moves detail to
  `.claude/MILESTONES_ARCHIVE.md`, leaves one-liners in place).

---

## Milestone 1: {{MILESTONE_1_NAME}} — IN PROGRESS

### Phase 1.1: {{PHASE_1_1_NAME}}

**Session:** {{YYYY-MM-DD}}

- {{DELIVERABLE_1}}
- {{DELIVERABLE_2}}

**Status:** in progress / complete / paused

---

<!-- Additional milestones below. Keep the file short — archive old
     milestones to a separate MILESTONES_ARCHIVE.md once they're >6 months
     stale to prevent the active doc from bloating. -->

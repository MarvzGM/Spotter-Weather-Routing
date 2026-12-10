# Graph Report - Spotter-Weather-Routing  (2026-12-11)

## Corpus Check
- 15 files · ~3,257 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 94 nodes · 80 edges · 14 communities (11 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ec193abe`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- {{PROJECT_NAME}} — Backend Optimization Config
- {{PROJECT_NAME}} — Project Test Configuration
- {{PROJECT_NAME}} — Frontend Design Config
- Spotter Weather-Aware Truck Routing
- {{PROJECT_NAME}} — Features
- {{PROJECT_NAME}} — Quick Reference
- {{PROJECT_NAME}} — Project Architecture Configuration
- Feature checklist
- Test cases
- {{PROJECT_NAME}} — Known Races & Flaky Patterns
- Milestone 1: {{MILESTONE_1_NAME}} — IN PROGRESS
- ARCHITECTURE.md
- routing-api-choice.md
- TIMELOG.md

## God Nodes (most connected - your core abstractions)
1. `{{PROJECT_NAME}} — Project Test Configuration` - 8 edges
2. `{{PROJECT_NAME}} — Backend Optimization Config` - 7 edges
3. `{{PROJECT_NAME}} — Frontend Design Config` - 7 edges
4. `Spotter Weather-Aware Truck Routing` - 7 edges
5. `{{PROJECT_NAME}} — Quick Reference` - 6 edges
6. `{{PROJECT_NAME}} — Project Architecture Configuration` - 6 edges
7. `{{PROJECT_NAME}} — Features` - 5 edges
8. `Feature checklist` - 5 edges
9. `Test cases` - 4 edges
10. `Architecture` - 4 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Communities (14 total, 3 thin omitted)

### Community 0 - "{{PROJECT_NAME}} — Backend Optimization Config"
Cohesion: 0.13
Nodes (14): Architecture, Backend Structure, Caching — What's Cacheable, Entity Examples, Entry Point, Error Handling, Migration Notes, Performance Targets (+6 more)

### Community 1 - "{{PROJECT_NAME}} — Project Test Configuration"
Cohesion: 0.14
Nodes (13): Config Files, Critical User Flows, Environments, Local Dev, Local Dev (primary testing environment), Negative Paths, Per Role, Production (READ ONLY — never modify) (+5 more)

### Community 2 - "{{PROJECT_NAME}} — Frontend Design Config"
Cohesion: 0.18
Nodes (10): Component Base Classes, Component Patterns, Component Tokens & Classes, Design Direction, Design Review Viewports, {{PROJECT_NAME}} — Frontend Design Config, Project-Specific Rules, Resolved Design Issues (+2 more)

### Community 3 - "Spotter Weather-Aware Truck Routing"
Cohesion: 0.25
Nodes (7): Check your work, ⛔ HARD RULE — NEVER BYPASS THE FULLSTACK-SKILL-PACK GATES, Test cases, Project facts, Spotter Weather-Aware Truck Routing, This project (owner's rules), Workflow

### Community 4 - "{{PROJECT_NAME}} — Features"
Cohesion: 0.29
Nodes (6): Archived, auth: Sign-in / Sign-out  [STATUS: Shipped]  [OWNER: full-stack], Planned, {{PROJECT_NAME}} — Features, Shipped, WIP

### Community 5 - "{{PROJECT_NAME}} — Quick Reference"
Cohesion: 0.29
Nodes (6): Common commands, Hot topics / gotchas, Pointers to full configs, {{PROJECT_NAME}} — Quick Reference, Stack, Where things live

### Community 6 - "{{PROJECT_NAME}} — Project Architecture Configuration"
Cohesion: 0.29
Nodes (6): Canonical examples, Directory map, Forbidden patterns, Known architectural debt (do not expand), Layering (FSD or equivalent), {{PROJECT_NAME}} — Project Architecture Configuration

### Community 7 - "Feature checklist"
Cohesion: 0.33
Nodes (5): A new feature — `**/features/**`, A new layer or shared piece — `**/shared/**`, A new view — `**/pages/**`, Any new file — `**`, Feature checklist

### Community 8 - "Test cases"
Cohesion: 0.40
Nodes (4): Discovery, Feature, Regression, Test cases

### Community 9 - "{{PROJECT_NAME}} — Known Races & Flaky Patterns"
Cohesion: 0.50
Nodes (3): Entries, Format, {{PROJECT_NAME}} — Known Races & Flaky Patterns

### Community 10 - "Milestone 1: {{MILESTONE_1_NAME}} — IN PROGRESS"
Cohesion: 0.50
Nodes (3): Milestone 1: {{MILESTONE_1_NAME}} — IN PROGRESS, Phase 1.1: {{PHASE_1_1_NAME}}, {{PROJECT_NAME}} — Milestones

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Should `{{PROJECT_NAME}} — Backend Optimization Config` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Should `{{PROJECT_NAME}} — Project Test Configuration` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
# Feature checklist

What to check before adding a feature, a view or a layer. Each scope below is keyed by a path
glob: before you create or change a file, walk every scope whose glob matches its path, and
answer each row in your reply. The starter rows are the `architecture` skill's pre-flight
checklist; edit the globs to fit this project's folders, and add rows the project has learned.

This file is yours: setup writes it once, when it is absent, and never overwrites it.

## Any new file — `**`

- [ ] **Does it already exist?** Search `shared/`, `lib/` and the existing services and repositories first; reuse it if it does.
- [ ] **Am I fixing the cause or the symptom?** Find where the bad state starts and fix it there.
- [ ] **What's the blast radius if I'm wrong?** Read the files that would break; more than 5 dependents means a plan first.

## A new feature — `**/features/**`

- [ ] **Does it already exist?** Look for a feature or entity that already covers it.
- [ ] **Is this the right layer?** A feature is a user-facing action; it imports lower layers only, never `widgets/` or `pages/`.
- [ ] **Does an existing path accept a flag that gets me there?** Often cheaper than a new method or endpoint.

## A new view — `**/pages/**`

- [ ] **Is this the right layer?** A page is route-level composition of widgets and features.
- [ ] **Does it already exist?** Check for a page or widget that already shows this.

## A new layer or shared piece — `**/shared/**`

- [ ] **Are there ≥ 3 real callers?** With fewer than 3, keep it inline; do not extract a new primitive.
- [ ] **Is this the right layer?** `shared/` is domain-agnostic: no business rules, no named entities.
- [ ] **What's the blast radius if I'm wrong?** Every higher layer may import `shared/`; list the callers first.

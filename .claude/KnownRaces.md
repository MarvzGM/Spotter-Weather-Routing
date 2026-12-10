# {{PROJECT_NAME}} — Known Races & Flaky Patterns

Project-specific registry of race conditions, flaky selectors, and timing
hazards the testing workflow should be aware of. Seeded empty by
`/fullstack-skill-pack:setup`; populated as new flakes are diagnosed.

**When to add an entry:** a test fails intermittently, root cause turns out
to be a timing or ordering issue, and the fix is a specific wait/assertion
pattern rather than a code change. Log the pattern so future tests in the
same area don't rediscover it.

**Format:** one row per known race. Keep descriptions short; link to the
commit or PR that fixed it.

---

## Format

```
### <short title>
- **Area:** <feature / page / component>
- **Symptom:** <what the test sees when the race loses>
- **Root cause:** <why it happens>
- **Workaround in tests:** <specific waitFor / networkidle / assertion pattern>
- **Fixed in:** <PR link or commit sha>
- **Added:** <YYYY-MM-DD>
```

---

## Entries

<!-- Add entries below this line. Leave the section empty if none are known yet. -->

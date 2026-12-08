# AI Development Instructions

1. Read [`docs/README.md`](docs/README.md), then the relevant architecture, business, database, and API references.
2. Inspect the live source and trace the complete affected workflow before proposing or making a change. Search for existing services and call sites first.
3. Treat checkout, delivery state transitions, balances, refunds, commissions, and payouts as sensitive. Identify all dependent models/services and preserve transaction boundaries and idempotency behavior.
4. Preserve established API contracts and module patterns. Keep changes scoped; do not invent rules where the implementation or requirements are unclear.
5. Report findings and impact before implementation when requested. Otherwise implement only the requested change and verify it with the narrowest relevant tests, lint, or build. State precisely what was and was not run.
6. Update the corresponding documentation in the same change whenever models, routes, architecture, integrations, or business workflows change. Keep claims linked to source and mark unknowns explicitly.

Do not perform unrelated refactoring, silently change business behavior, duplicate existing logic, claim unrun tests passed, or treat design notes and UI copy as proof of backend functionality.

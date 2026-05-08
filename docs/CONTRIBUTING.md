# Contributing to RustBuddy

We love PRs.

## Local dev

```sh
make install
cp server/.env.example server/.env
make dev
```

The web SPA and marketing site are static; reload the browser to pick up changes. The server uses `node --watch` so it restarts on edit.

## Project conventions

- **Files**: lower_snake for SQL columns, camelCase for JS variables, kebab-case for URLs.
- **Routes**: each resource lives in its own file under `server/src/routes/` and is mounted at `/api/<resource>`.
- **Validation**: every request body is validated with `zod`. Coerce types at the edge.
- **DB**: prepared statements only (`db.prepare(...)`). No string concatenation into SQL.
- **Frontend**: views are small modules in `web/js/views/`. They receive `(root, ctx)` and render. Use `h()`/`clear()` from `util.js`. No frameworks.
- **Extension**: stay MV3, stay async.

## Tests

We are gradually expanding test coverage. New PRs should include:
- Unit tests for any new validation, alert routing, or marker diff logic.
- Manual test plan for UI changes (steps + expected behaviour).

## Issues

- Bugs: use the bug template, attach logs (`docker compose logs --tail 200`).
- Features: open a discussion first if it adds a new dependency or new permission.

## Code of Conduct

Be excellent to each other.

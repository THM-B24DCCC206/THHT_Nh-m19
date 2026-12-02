# Project State — TV3-FIX-001

## Safe checkpoint

- Branch: `feature/tv3-dashboard`.
- Pre-fix archive: `.tv3-checkpoints/TV3-FIX-001-before.zip` (Git-ignored).
- Archive excludes `node_modules/`, `dist/`, `.env`, runtime databases and caches.
- No commit, push, merge, reset, clean or rollback was performed.

## Frontend state

- Seven functional routes remain implemented.
- Producer validation/event-ID behavior, replay union/guard, URL filters and shared health polling are fixed.
- Frontend automated regression suite exists in `src/pages/*.test.tsx`.
- Runtime API URLs remain environment-driven through `.env.example`.

## Integration state

- Middleware-independent endpoints and TC04 can run against `:8000`.
- Final live verification returned HTTP 200 for health, logs, DLQ and routing rules. TC04 returned the expected HTTP 400 / `INVALID_FORMAT` and created DLQ entry `9`.
- Frontend quality gate passed: build, typecheck, ESLint and 9/9 automated tests. Middleware unit tests passed 11/11.
- Finance is not available at the expected `:8001` contract; `:8001` belongs to an unrelated process.
- LMS `:8002` and Notification `:8003` are unavailable.
- TC01–TC03 and TC05–TC06, including successful Replay, remain blocked by TV1.

## Git tracking

- `dashboard/` and `.gitignore` have been committed and pushed to `origin/feature/tv3-dashboard` (initial release commit `92ff886`, `TV3-GIT-002` docs cleanup `0df24c2`, and `TV3-GIT-003` DLQ regression fix).
- `.gitignore` excludes local `.tv3-checkpoints/`, `node_modules/`, `dist/`, `.env`, databases, virtual environments and caches.
- Backend source (`middleware/`) is unchanged; ignored `middleware.db` may contain runtime test data.

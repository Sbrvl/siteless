# Blockers and decisions for the maintainer

Nothing here blocks the build. Items are listed with the exact action needed.

## Revoked keys

None required. The security scan of the full history (gitleaks, trufflehog, manual greps) found
no secret in any commit. The local `.env` was never committed.

## Before making the repository public

1. **Name check.** An unrelated GitHub repository named `siteless` with a similar pitch was
   created in December 2026 (0 stars, README only). Keep the name, or rename with
   `gh repo rename <new-name> -R Sbrvl/siteless`.
2. **Old commits.** `main` was replaced by a clean single-commit history. GitHub can keep
   unreferenced old commits reachable by their SHA for a while. They contain no secrets, only the
   old author email. To purge them anyway, ask GitHub Support to run garbage collection on the
   repository.

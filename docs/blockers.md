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
3. **Private vulnerability reporting.** SECURITY.md and the issue template link to it. Turn it on
   under Settings → Code security → Private vulnerability reporting, or with
   `gh api -X PUT repos/Sbrvl/siteless/private-vulnerability-reporting`.
4. **Demo video.** GitHub plays a video inline only when it is uploaded through the web editor.
   Edit README.md on github.com, drag `docs/screenshots/demo.mp4` under the GIF, and commit.
5. **Live evals (optional).** Add an `LLM_API_KEY` repository secret and run the `evals` workflow
   with "live" to regenerate the recorded planner outputs with a real model.
6. **Go public.** Settings → General → Danger Zone → Change visibility → Public, or
   `gh repo edit Sbrvl/siteless --visibility public --accept-visibility-change-consequences`.

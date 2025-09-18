# Blockers and decisions for the maintainer

Nothing here blocks the build. Each item says the exact action needed.

## Needs you

- [ ] **Live Serper check, with photos.** Everything Serper-related is tested on recorded
      responses only. Put a `SERPER_API_KEY` in `.env`, leave `DEMO_MODE` unset, and run one
      small search (for example "plumber" in "Laval, QC", a few queries, a few cents). Check that
      the run's cost matches the plan's estimate, that leads carry ratings and reviews, and that
      place cards show photos (the API proxies them from Google's photo hosts only; see
      `apps/api/src/siteless/photos.py`).
- [ ] **LLM evals: planner, pitches and the fallback gate.** The recorded outputs are
      hand-written, so the LLM paths have never been scored on a real model. With
      `LLM_API_KEY` (or a local Ollama: `LLM_BASE_URL=http://localhost:11434/v1`, any key, and
      `LLM_MODEL` set to a pulled model), from `apps/api`:
      `uv run python evals/run_evals.py --live` for the planner and
      `uv run python evals/pitch/run_pitch_evals.py --live` for the pitches. The pitch run also
      measures how often a draft is rejected and falls back to the template; it must stay
      within the limit in [evals.md](evals.md). Review and commit the new recordings.
- [ ] **Native-speaker review of the wording.** `apps/api/src/siteless/trades.yaml` (92 trades,
      16 languages) and the pitch templates in `apps/api/src/siteless/pitch/` (7 languages) were
      written without native speakers. Ask one per language to check the search terms people
      really type and the tone of the pitches.
- [ ] **Social preview image.** Settings → General → Social preview → Edit → Upload an image,
      and pick [`docs/social-preview.png`](social-preview.png) (1280×640). GitHub has no API for it.
- [ ] **Inline demo video (optional).** The README shows `docs/demo.gif` and links
      `docs/demo.mp4`. GitHub plays a video inline only when it is uploaded through the web
      editor: edit README.md on github.com, drag `docs/demo.mp4` under the GIF, and commit. Skip
      this if the GIF is enough.

## Revoked keys

None required. The security scan of the full history (gitleaks, trufflehog, manual greps) found
no secret in any commit. The local `.env` was never committed.

---
name: delete-comment
description: Find every code comment in WannaRun, classify each one (tautology, stale, excuse, decision record), delete it, file issues for excuses, move decision records into ADRs, and ratchet the comment baseline down. Use when asked to clean up comments, run /delete-comment, or when `node scripts/comments.mjs --check` fails.
---

# /delete-comment

Comments are banned in this codebase. Knowledge lives in code (names, types, tests), in ADRs (`docs/adr/`), or in GitHub issues. This skill repeats the cleanup whenever comments creep back in.

## 1. Inventory

```bash
node scripts/comments.mjs --summary     # counts per file + lines that deleting all of them would shed
node scripts/comments.mjs > comments.json   # every comment: file, line, endLine, kind, ownLine, text
```

Scope: `frontend/src`, `frontend/tests`, frontend config files, `frontend/index.html`, `backend/` (Python `#` comments and docstrings), `scripts/`. Tool directives (`@ts-expect-error`, `eslint-disable`, `noqa`, `type: ignore`, shebangs) are not comments and stay.

Narrow the run to a section when asked (`jq '[.[] | select(.file | startswith("frontend/src/screens"))]'`).

## 2. Classify every comment

| Category | Test | Action |
|---|---|---|
| Tautology | Restates what the code, a name or a type already says; section labels | Delete |
| Stale | Describes behaviour the code no longer has (check the code, don't trust the comment) | Delete |
| Excuse | Justifies a hack: silent catch-alls, magic numbers tuned by feel, duplicated logic, timeouts papering over races, "for now" | Delete **and** file an issue for the real fix |
| Decision Record | A non-obvious, important decision a maintainer must know (product/privacy/safety rules, thresholds with reasons, platform quirks that force a design, cross-module invariants) | Delete **and** move into an ADR |

When in doubt between Tautology and Decision Record, ask: would a competent maintainer get this wrong without being told? If not, it is a Tautology.

## 3. Act

- **Delete precisely.** Whole lines for own-line comments; the whole `{/* … */}` in JSX; trailing comments with their whitespace; an empty `catch { /* … */ }` becomes `catch {}`. A Python docstring that is the only statement in a body becomes `...`. Never change behaviour while deleting.
- **Excuse → issue.** One issue per distinct hack (merge duplicates), Korean, with file:line, what the shortcut is, and what a proper fix looks like:
  ```bash
  gh issue create -R pineconekr/WannaRun --title "…" --body-file issue.md --label tech-debt
  ```
- **Decision Record → ADR.** Group by topic; extend an existing ADR in `docs/adr/` before creating a new one. New ADRs take the next number (`NNNN-kebab-title.md`) and follow `docs/adr/README.md`. Restate the decision so it stands alone (numbers and reasons included), then add it to the index in `docs/adr/README.md`.

## 4. Verify and ratchet

```bash
cd frontend && npx.cmd tsc --noEmit && npm.cmd run build && npm.cmd run test:tracking && npm.cmd run test:territory && npm.cmd run test:zombie
uv run python -m pytest backend/tests -q -p no:warnings
node scripts/comments.mjs --ratchet    # lowers comment-baseline.json; refuses to raise it
node scripts/comments.mjs --check      # what `npm run lint:comments` runs
```

The baseline (`comment-baseline.json`) is a ratchet: per-file counts may only go down. A file with more comments than its baseline (or any comment in a new file) fails `--check`. Commit the lowered baseline together with the deletions, the ADRs and the issue links.

## 5. Report

Tell the user: comments found / deleted per category, issues filed (links), ADRs created or extended, lines shed, and the new baseline total.

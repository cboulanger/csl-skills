# Working in this repository

This repo is a Claude Code plugin marketplace (`.claude-plugin/marketplace.json`) with one plugin, `plugins/csl`, plus an archive of CSL styles (`styles/`) published to GitHub Pages.

- To create or edit a CSL style, follow `plugins/csl/skills/csl-style/SKILL.md` (and its `references/`). Always validate and render after every edit:
  `node plugins/csl/skills/csl-style/scripts/validate.cjs <file>` and `node plugins/csl/skills/csl-style/scripts/render.cjs <file> --data <test-data>`.
- Archived styles live in `styles/<name>.csl` with test data in `styles/test-data/<name>.json`. When a user reports a problem with a reference, add that reference to the style's test data first.
- `plugins/csl/skills/csl-style/scripts/*.cjs` are generated. Edit `tools/src/*.js`, then run `npm run build:scripts` and commit both.
- Before committing, run `npm test` and `npm run build:site`.
- When working on a GitHub issue about a style: if the request contradicts a deliberate convention of the style (not clearly a bug), don't implement it; comment with the discrepancy and ask for confirmation. After fixing, summarize the change in the issue and say it was made by a coding agent.

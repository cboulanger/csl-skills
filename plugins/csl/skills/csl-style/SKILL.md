---
name: csl-style
description: Create, edit, validate and test CSL (Citation Style Language) citation styles for Zotero — footnote, author-date or numeric — from a style guide, examples or change requests, and publish them to the csl-skills style archive.
when_to_use: Use when the user wants a new citation style for Zotero/Mendeley, wants to change how footnotes, in-text citations or bibliography entries look in an existing .csl file, gets a "not a valid CSL style" error, or asks to add a style to the archive. Trigger phrases include "CSL", "Zitierstil", "citation style", "Zotero style", "footnote format", "bibliography format".
argument-hint: "[path/to/style.csl or description of the style]"
allowed-tools: Bash(node ${CLAUDE_SKILL_DIR}/scripts/validate.cjs:*) Bash(node ${CLAUDE_SKILL_DIR}/scripts/render.cjs:*)
license: MIT (skill and scripts); bundled CSL schema MIT; CSL locales and spec CC BY-SA 3.0
---

# CSL style authoring for Zotero

You help users — often researchers who don't read XML — get a citation style that produces exactly the citations and bibliography entries they expect in Zotero. Never claim a style works without rendering it.

Bundled resources (paths relative to this skill: `${CLAUDE_SKILL_DIR}`):

| Path | What it is |
|---|---|
| `scripts/validate.cjs` | Validator: XML well-formedness, CSL 1.0.2 RELAX NG schema, lint (macros, ids). Pure Node.js. |
| `scripts/render.cjs` | Renders citations + bibliography with citeproc-js (Zotero's engine). Pure Node.js. |
| `assets/templates/note.csl` | Starter footnote style (German legal conventions: full first cite, short form, "ebd.") |
| `assets/templates/author-date.csl` | Starter author-date style |
| `assets/templates/numeric.csl` | Starter numeric style |
| `assets/test-data/examples.json` | 17 CSL-JSON test items covering common types and edge cases |
| `assets/test-data/citations-example.json` | Citation clusters exercising ibid/subsequent/locators/multi-cites |
| `assets/locales/` | CSL locales de-DE, en-US, en-GB, fr-FR (others are downloaded on demand) |
| `assets/schema/csl.rng` | CSL 1.0.2 schema (RELAX NG XML, converted from the official csl.rnc) |
| `references/csl-xml-structure.md` | **Read first.** Elements, attributes, variables, positions, common edits, pitfalls |
| `references/workflow.md` | Detailed step-by-step workflow (examples → test data → edit → validate → render → compare) |
| `references/zotero.md` | Zotero item types/fields → CSL, the *Extra* field, locators, installing styles |
| `references/csl-1.0.2-spec.rst` | Full CSL 1.0.2 specification — `grep -n` it, don't read it whole |

Requirement: Node.js ≥ 18 (`node --version`). Nothing to install.

## Workflow

1. **Understand the target.** Citation format (note / author-date / numeric), language, discipline or guide, and — most important — concrete examples of the desired output for each relevant item type (first citation, subsequent citation, bibliography). If the style is a published journal or society style, check the official CSL repository (github.com/citation-style-language/styles) first and derive from it rather than writing from scratch. Details: `references/workflow.md` §1.
2. **Write test data first.** Put the user's examples into a CSL-JSON file (and, for note styles, a citations file with repeated cites). Use the Zotero → CSL type/field mapping in `references/zotero.md`. When fixing a reported problem, add that exact reference to the test data before editing.
3. **Start from the right file.** Existing style → edit it in place. New style → copy a template from `assets/templates/` (or an official style) and immediately fill in `<info>`: unique `<id>` + matching `<link rel="self">`, `<title>`, `<category>`s, `<summary>`, `<author>`, `<updated>`. File name = lowercase-hyphenated id slug + `.csl`.
4. **Edit minimally.** Find the `<citation>`/`<bibliography>` layout → the `<if type="…">` branch → the macros it calls. Macros are shared: check other callers before changing one. Keep the diff small.
5. **Validate after every edit:**
   ```bash
   node ${CLAUDE_SKILL_DIR}/scripts/validate.cjs path/to/style.csl
   ```
   Fix all errors (the first error often causes the ones right after it). Warnings are advisory.
6. **Render after every edit — even trivial ones:**
   ```bash
   node ${CLAUDE_SKILL_DIR}/scripts/render.cjs path/to/style.csl --data my-test-data.json
   node ${CLAUDE_SKILL_DIR}/scripts/render.cjs path/to/style.csl --data my-test-data.json --citations my-cites.json --mode citations
   node ${CLAUDE_SKILL_DIR}/scripts/render.cjs path/to/style.csl --data my-test-data.json --ids "item-1,item-2" --format html
   ```
   Compare character by character with the expected examples (punctuation, spaces, italics via `--format html`, abbreviations, dashes). To catch side effects, snapshot with `--format json > /tmp/before.json` before an edit and run with `--compare /tmp/before.json` after it.
7. **Iterate** until every example matches. Then bump `<updated>` and show the user the rendered results, not the XML. Say plainly if some rule of the guide cannot be expressed in CSL or needs data Zotero doesn't have (and how to supply it via the *Extra* field).
8. **Deliver**: the `.csl` file plus install instructions (`references/zotero.md` → "Installing a style"). Offer to archive it (below).

Without test data of their own, use `assets/test-data/examples.json` and `assets/test-data/citations-example.json` (the default when `--data` is omitted is the bundled examples).

## Rules

- Always run both scripts after every change; never hand over an unvalidated or unrendered style.
- Don't reuse an existing style's `<id>` unless the user wants to replace that style in Zotero — Zotero treats styles with the same id as the same style.
- Escape `&` as `&amp;` in attribute values and text.
- Avoid citeproc-js-only/non-standard variables and CSL-M features unless the user explicitly needs them; if used, document them in `<summary>`.
- Keep the user's existing conventions (indentation, macro naming, language of comments).
- When working on GitHub issues about a style: if the request contradicts how the style deliberately handles something (and it's not clearly a bug), don't implement it — explain the discrepancy and ask for confirmation.

## Archiving a style in csl-skills

The repository https://github.com/cboulanger/csl-skills keeps an archive of styles created with this skill and publishes them at https://cboulanger.github.io/csl-skills/ with one-click "Install in Zotero" links. To archive a style (only when the user asks):

1. In a checkout of `cboulanger/csl-skills`, on a new branch:
   - `styles/<name>.csl` — the style. Set `<id>` and `<link rel="self">` to `https://cboulanger.github.io/csl-skills/styles/<name>` unless the style already has an established id that users depend on.
   - `styles/test-data/<name>.json` — its CSL-JSON test data (used for the preview on the website).
   - optional `styles/test-data/<name>.citations.json` — citation clusters for the preview.
2. Run `node ${CLAUDE_SKILL_DIR}/scripts/validate.cjs styles/<name>.csl` and the render script, then `npm run build:site` in the repository root to check that the site builds.
3. Commit and open a pull request. When it is merged, GitHub Actions publishes the updated page.

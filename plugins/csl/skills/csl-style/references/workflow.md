# Workflow: creating or changing a CSL style

This is the detailed loop behind the summary in `SKILL.md`. `$SKILL` below means the skill directory (the folder containing `SKILL.md`).

```
User describes the citation style (guide, examples, or a change request)
        ↓
Collect concrete examples → turn them into CSL-JSON test items
        ↓
Pick a starting point (template, existing style, or the user's file)
        ↓
Edit the CSL XML
        ↓
validate.cjs  ──✖──► fix and repeat
        ↓ ✔
render.cjs → compare with the expected output, item by item
        ↓
Repeat until every example matches; then deliver / archive
```

---

## 1. Understand the request

Find out (ask only for what you can't infer):

1. **Citation format** — footnotes (`note`), author-date `(Kuhn 2012, 23)`, numeric `[1]`, or label `[Kuh12]`.
2. **Language** of the documents the style is used in (sets `default-locale`, terms like "Hrsg."/"ed.", date formats).
3. **Discipline / guide** the style follows (e.g. German legal citation, Chicago notes, APA 7, a journal's author guidelines). If it is a published journal style, first check whether the official CSL repository already has it (https://github.com/citation-style-language/styles, also https://www.zotero.org/styles) — deriving from an existing style is faster and more reliable than starting from scratch.
4. **Examples** — for each reference type that matters: what the first footnote / in-text citation looks like, what the subsequent/short form looks like, and what the bibliography entry looks like. Ask for real examples (copied from a style guide or a published article). They are the test oracle.
5. **Where** a change applies — citations, bibliography or both.

## 2. Turn the examples into test data

Write the user's examples as CSL-JSON items in a test-data file (one per style, e.g. `test-data/<style-name>.json`). Use the bundled `$SKILL/assets/test-data/examples.json` as a model for the field names; `zotero.md` maps Zotero fields to CSL variables.

- Give each item a stable, readable `id` (`"stolleis-1988"`).
- Use the CSL item type that Zotero will export for that kind of source (see `zotero.md`), not the one that seems logically right.
- Include the awkward cases: 2 and 4+ authors, editors instead of authors, missing date, editions, multi-volume works, name particles ("von"), corporate authors (`{"literal": "European Commission"}`), DOI vs. URL.
- When the user reports a problem with a specific reference, add exactly that reference to the test data **before** changing the style, so the change can be verified 1:1.

For note styles, also write a citations file (see `$SKILL/assets/test-data/citations-example.json`) that cites the same item repeatedly, with and without locators, so that first/subsequent/ibid forms are exercised:

```json
[
  { "items": [ { "id": "stolleis-1988", "locator": "23", "label": "page" } ] },
  { "items": [ { "id": "stolleis-1988", "locator": "25", "label": "page" } ] },
  { "items": [ { "id": "other-item" } ] },
  { "items": [ { "id": "stolleis-1988", "locator": "40", "label": "page" } ] }
]
```

## 3. Choose a starting point

| Situation | Start from |
|---|---|
| Change to an existing style | That file — never rewrite from scratch |
| A known guide that exists in the CSL repository | Download that style, rename it (new `<id>`, `<title>`, `<link rel="self">`, add `<link rel="template">` pointing to the original) |
| New footnote style | `$SKILL/assets/templates/note.csl` |
| New author-date style | `$SKILL/assets/templates/author-date.csl` |
| New numeric style | `$SKILL/assets/templates/numeric.csl` |

When creating a new style, immediately fill in `<info>`:

- `<title>` — human-readable, in the style's language if appropriate.
- `<id>` and `<link rel="self">` — a unique URI. For styles that will be archived in the csl-skills repository use `https://cboulanger.github.io/csl-skills/styles/<file-name-without-.csl>`; otherwise any unique URI. **Zotero identifies styles by `<id>`: installing a style with the same id replaces the old one.** Never reuse the id of an official style unless you mean to replace it.
- `<category citation-format="…"/>` (exactly one) and one or more `<category field="…"/>` (e.g. `law`, `history`, `social_science`, `generic-base`).
- `<summary>`, `<author>`/`<contributor>`, `<updated>` (ISO 8601 timestamp — bump it on every change), `<rights>` (CC BY-SA 3.0 is the convention for CSL styles).

File name: lowercase, hyphen-separated, ASCII only, `.csl` extension, matching the last path segment of the id.

## 4. Edit

- Locate the `<citation>` or `<bibliography>` layout, then the `<if type="…">` branch for the item type, then the macros it calls.
- Check whether a macro you edit is used elsewhere (`grep -n 'macro="name"'`). If the change should apply in one place only, create a new macro.
- Keep edits minimal and local. Don't reformat or reorder the file — the user (or git) needs to see the diff.
- For element/attribute details, grep the spec: `grep -n -A20 '^Names$' $SKILL/references/csl-1.0.2-spec.rst`.

## 5. Validate

```bash
node $SKILL/scripts/validate.cjs path/to/style.csl
```

It reports XML errors, CSL 1.0.2 schema errors (with line numbers) and lint warnings (undefined/unused macros, id ≠ self link, BOM). Fix every **error**. Warnings are advisory. A later error on the same line or the next line is often a consequence of the first one — fix the first, re-run.

## 6. Render and compare

```bash
node $SKILL/scripts/render.cjs path/to/style.csl --data test-data/my-style.json
node $SKILL/scripts/render.cjs path/to/style.csl --data test-data/my-style.json --citations test-data/my-style-cites.json --mode citations
node $SKILL/scripts/render.cjs path/to/style.csl --data test-data/my-style.json --ids "stolleis-1988,other-item"
```

Compare each rendered line against the expected example, character by character: punctuation, spaces, italics (use `--format html` to see `<i>`), capitalization, en dash in page ranges, abbreviations ("S.", "Hrsg.", "Aufl."), and the order of elements.

To make sure a change didn't break anything else, snapshot before editing and compare after:

```bash
node $SKILL/scripts/render.cjs style.csl --data data.json --format json > /tmp/before.json
# … edit …
node $SKILL/scripts/render.cjs style.csl --data data.json --compare /tmp/before.json
```

Only the items you intended to change should appear in the diff.

If render prints `citeproc could not process the style`, the style has a structural problem that validation may not catch (e.g. a call to an undefined macro) — fix that first.

## 7. Iterate and report

Repeat 4–6 until all examples match. Then show the user the final rendered output for their examples (not the XML), and tell them about anything you could not match and why (e.g. a guide rule that needs information Zotero does not store).

## 8. Deliver

- Bump `<updated>`.
- Give the user the `.csl` file and explain how to install it in Zotero (`zotero.md` → "Installing a style").
- If the user wants the style archived and published, follow "Archiving a style" in `SKILL.md`.

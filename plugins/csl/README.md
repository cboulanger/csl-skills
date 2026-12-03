# csl — CSL styles for Zotero

Claude Code plugin with one skill, `csl-style`, for creating and editing Citation Style Language styles and checking them the way Zotero will render them.

- Validator: CSL 1.0.2 RELAX NG schema + lint checks, pure Node.js (`skills/csl-style/scripts/validate.cjs`)
- Renderer: citeproc-js, citations (incl. ibid/subsequent positions and locators) and bibliography (`skills/csl-style/scripts/render.cjs`)
- Templates for footnote, author-date and numeric styles; generic CSL-JSON test data; locales; reference notes on CSL and Zotero; the CSL 1.0.2 specification

Install: `/plugin marketplace add cboulanger/csl-skills`, then `/plugin install csl@csl-skills`. Requires Node.js ≥ 18.

See the [repository README](https://github.com/cboulanger/csl-skills) for details.

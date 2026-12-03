# csl-skills

A [Claude Code](https://claude.com/claude-code) plugin marketplace for creating **Citation Style Language (CSL)** styles for **Zotero**, plus an archive of the styles made with it.

- **Plugin `csl`** — a skill that writes, edits, validates and tests CSL styles. It ships the CSL 1.0.2 schema, a pure-Node.js validator, a citeproc-js renderer (the engine Zotero uses), starter templates, test data, locales, and reference notes on CSL and Zotero.
- **Style archive** — [`styles/`](styles/) holds finished styles with their test data.
- **Website** — <https://cboulanger.github.io/csl-skills/> lists the archived styles with previews and **Install in Zotero** links.

It grew out of the agent workflow in [mpilhlt/csl-style-dept-auer](https://github.com/mpilhlt/csl-style-dept-auer), generalised so it works for any style and any project.

## Install the plugin

In Claude Code:

```
/plugin marketplace add cboulanger/csl-skills
/plugin install csl@csl-skills
```

Then describe the style you need, or point Claude at a `.csl` file:

> Create a Zotero footnote style for German legal history: first citation in full with the author's initials in italics, later citations as "Author, Short title, page", "ebd." for ibid. Here are examples from our style sheet: …

> In `my-style.csl`, book chapters should show the editors before the book title, like *Esser*, Richterrecht, in: Esser/Thieme (Hg.), FS Hippel, 1967, S. 95.

The skill (`/csl:csl-style`) turns your examples into test data, edits the style, validates it against the CSL schema and renders it with citeproc-js after every change until the output matches. Requirements: Node.js 18 or later; nothing else to install.

You can also use the scripts directly:

```bash
SKILL=plugins/csl/skills/csl-style
node $SKILL/scripts/validate.cjs my-style.csl
node $SKILL/scripts/render.cjs my-style.csl --data my-items.json [--citations my-cites.json] [--mode citations|bibliography] [--format text|html|json]
```

## Install a style in Zotero

On the [website](https://cboulanger.github.io/csl-skills/), click **Install in Zotero** (Zotero must be running and the [Zotero Connector](https://www.zotero.org/download/connectors) installed in your browser). Or download the `.csl` file and add it in Zotero → Settings → Cite → **+**.

## Add a style to the archive

1. Put the style in `styles/<name>.csl` (lowercase, hyphenated). For new styles, use `https://cboulanger.github.io/csl-skills/styles/<name>` as `<id>` and `<link rel="self">`.
2. Add CSL-JSON test data as `styles/test-data/<name>.json` (and optionally citation clusters as `styles/test-data/<name>.citations.json`). They are used for the preview on the website.
3. Run `npm ci && npm test && npm run build:site` and open `_site/index.html`.
4. Open a pull request. When it's merged into `main`, GitHub Actions rebuilds and publishes the site.

Or ask Claude: *"Archive this style in csl-skills"*. The skill knows the steps.

## Repository layout

```
.claude-plugin/marketplace.json     marketplace definition
plugins/csl/                        the plugin
  .claude-plugin/plugin.json
  skills/csl-style/
    SKILL.md                        skill instructions
    references/                     CSL structure, workflow, Zotero notes, CSL 1.0.2 spec
    assets/templates/               note, author-date, numeric starter styles
    assets/test-data/               generic CSL-JSON items and citation clusters
    assets/locales/                 CSL locales (others are downloaded on demand)
    assets/schema/csl.rng           CSL 1.0.2 schema (RELAX NG XML)
    scripts/validate.cjs            bundled validator   (source: tools/src/validate.js)
    scripts/render.cjs              bundled renderer    (source: tools/src/render.js)
styles/                             archived styles
styles/test-data/                   their test data
tools/                              sources, bundler, site builder, tests
.github/workflows/pages.yml         test + deploy GitHub Pages
```

## Development

```bash
npm ci
npm run build:scripts   # after editing tools/src/*.js — commit the regenerated scripts/*.cjs
npm test
npm run build:site      # writes _site/
```

To update the schema, convert the official `csl.rnc` from [citation-style-language/schema](https://github.com/citation-style-language/schema) to RELAX NG XML (for example with `rnc2rng` or `trang`), strip `a:documentation` annotations, and replace `assets/schema/csl.rng`.

## License

Code and skill text: MIT. Styles, locales and the CSL specification keep their own licenses (mostly CC BY-SA 3.0). See [LICENSE](LICENSE).

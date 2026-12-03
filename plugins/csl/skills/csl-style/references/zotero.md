# Zotero notes for CSL style authors

Zotero renders styles with **citeproc-js**, the same engine the bundled `render.cjs` uses, so what you see in the render output is what users see in Word/LibreOffice/Google Docs.

---

## Installing a style

Tell users one of these (Zotero 7):

1. **From a web page** — with the Zotero Connector installed in the browser and Zotero running, clicking a link to a `.csl` file offers to install it. (This is what the "Install in Zotero" buttons on the csl-skills style archive use.)
2. **From a file** — Zotero → *Settings* (macOS: *Zotero → Settings*; Windows/Linux: *Edit → Settings*) → *Cite* → the **+** button below the style list → choose the `.csl` file.
3. **Double-click** the `.csl` file if the operating system opens `.csl` files with Zotero.

Notes:

- Zotero identifies styles by `<info><id>`. Installing a file with an id that is already installed **replaces** that style (Zotero asks first). That is how users update a style. Changing the id creates a second, separate style.
- If the file fails schema validation, Zotero warns "… is not a valid CSL 1.0.1 style file… Do you want to continue?". Installing anyway works, but you should fix the file instead (`validate.cjs`).
- Styles installed from outside the Zotero Style Repository don't auto-update. Users have to install the new version.
- The installed style appears in the style list under its `<title>`. Documents remember the style id, so keep the id stable across versions.
- **Live preview:** *Settings → Cite → Style Editor* (in Zotero 7 also under *Tools → Developer → Style Editor*) shows the current style applied to the items selected in the library. That's the quickest way for users to check a style against their own data.

## Zotero item types → CSL types

Test data must use the CSL type that Zotero *exports*, otherwise the style is tested with the wrong branch.

| Zotero item type | CSL type |
|---|---|
| Book | `book` |
| Book Section | `chapter` |
| Journal Article | `article-journal` |
| Magazine Article | `article-magazine` |
| Newspaper Article | `article-newspaper` |
| Encyclopedia Article | `entry-encyclopedia` |
| Dictionary Entry | `entry-dictionary` |
| Conference Paper | `paper-conference` |
| Thesis | `thesis` |
| Report | `report` |
| Web Page | `webpage` |
| Blog Post | `post-weblog` |
| Forum Post | `post` |
| Case | `legal_case` |
| Statute | `legislation` |
| Bill | `bill` |
| Hearing | `hearing` |
| Patent | `patent` |
| Letter, Email, Instant Message | `personal_communication` |
| Manuscript | `manuscript` |
| Interview | `interview` |
| Film, Video Recording | `motion_picture` |
| TV / Radio Broadcast | `broadcast` |
| Audio Recording, Podcast | `song` |
| Presentation | `speech` |
| Artwork | `graphic` |
| Map | `map` |
| Software (Computer Program) | `software` |
| Dataset | `dataset` |
| Standard | `standard` |
| Preprint | `article` |
| Document | `document` |

An item's type can be overridden from Zotero's *Extra* field with a line `type: <csl-type>` (see below).

## Zotero fields → CSL variables

| Zotero field | CSL variable |
|---|---|
| Title | `title` |
| Short Title | `title-short` (used by `form="short"` on `title`) |
| Publication / Book Title / Encyclopedia Title / Website Title / Proceedings Title | `container-title` |
| Journal Abbr | `container-title-short` (used by `form="short"` on `container-title`) |
| Series | `collection-title` |
| Series Number | `collection-number` |
| Volume | `volume` |
| # of Volumes | `number-of-volumes` |
| Issue | `issue` |
| Pages | `page` (and the derived `page-first`) |
| # of Pages | `number-of-pages` |
| Edition | `edition` |
| Place | `publisher-place` (also `event-place` for conference papers/presentations) |
| Publisher / University / Institution | `publisher` |
| Date | `issued` |
| Accessed | `accessed` |
| URL | `URL` |
| DOI | `DOI` |
| ISBN / ISSN | `ISBN` / `ISSN` |
| Type / Thesis Type / Report Type / Genre | `genre` |
| Report Number / Bill Number / Docket Number / Public Law Number | `number` |
| Court (Case) | `authority` |
| Reporter (Case) | `container-title` |
| Reporter Volume / First Page (Case) | `volume` / `page` |
| Date Decided (Case) / Date Enacted (Statute) | `issued` |
| Code / Code Number (Statute) | `container-title` / `volume` |
| Section (Statute, Newspaper) | `section` |
| Archive / Loc. in Archive | `archive` / `archive_location` |
| Call Number | `call-number` |
| Language | `language` |
| Extra | `note` (after cheater-syntax lines are extracted) |
| Abstract | `abstract` |

Creators: Author → `author`, Editor → `editor`, Series Editor → `collection-editor`, Book Author → `container-author`, Translator → `translator`, Reviewed Author → `reviewed-author`, Recipient → `recipient`, Interviewer → `interviewer`, Director → `director`. The generic "Contributor" role is **not** exported to CSL.

## The Extra field ("cheater syntax")

Zotero passes lines of the form `variable-name: value` in the *Extra* field to citeproc as CSL variables. This is how users supply data Zotero has no field for:

```
original-date: 1962
original-publisher-place: Leipzig
original-title: Die Lehre vom richtigen Rechte
type: legal_commentary
event-place: Berlin
```

- Dates use ISO format (`1962`, `1962-03`, `1962-03-25`).
- Names use `variable-name: Family || Given` (e.g. `original-author: Savigny || Friedrich Carl von`).
- `type:` overrides the item type.
- Any CSL variable works, which is why styles sometimes test variables Zotero has no UI for. Document such requirements in the style's `<summary>` or the archive description so that users know what to put into *Extra*.
- citeproc-js also accepts some non-standard variables (for example `range-label: column` used by a German legal style to print "Sp." instead of "S."). They work in Zotero, but a style that tests them fails CSL schema validation. Prefer standard variables.

## Locators

When users cite in Word, they pick a locator label (page, chapter, section, paragraph, column, line, note, volume, verse, figure, folio, issue, opus, part, sub verbo, book, …). The CSL variable is `locator`; the chosen label is available through `<label variable="locator"/>` and testable with `<if locator="section">`. `form="symbol"` gives "§" for section and "¶" for paragraph where the locale defines symbols.

In the render script, give the label in the citations file: `{"id": "x", "locator": "823", "label": "section"}`.

## Language handling

- `default-locale` on `<style>` sets the language of terms and dates. Zotero lets users override it in the bibliography dialog and in the document preferences, if the style doesn't force it.
- Items have a *Language* field. citeproc-js uses it for title casing: English `text-case="title"` is applied only to items whose language is English (or empty).
- Test non-default languages with `--locale en-US` in the render script.

## Note styles in practice

- Zotero passes the footnote number as `noteIndex`; position tests (`first`, `subsequent`, `ibid`, `ibid-with-locator`, `near-note`) depend on it. Users must use real footnotes in Word for these to work.
- `first-reference-note-number` gives the footnote number of the first citation (for "(Fn. 3)" cross-references).
- `subsequent-author-substitute` in the bibliography gives "ders." / "—".

# Style archive

Each style is `<name>.csl`, with CSL-JSON test data in `test-data/<name>.json` (and optional citation clusters in `test-data/<name>.citations.json`). The website at https://cboulanger.github.io/csl-skills/ is built from this folder.

| Style | Source |
|---|---|
| `juristische-zitierweise-mpilhlt-abt-auer.csl` | Mirror of [mpilhlt/csl-style-dept-auer](https://github.com/mpilhlt/csl-style-dept-auer) (`csl/`), German legal citation style of Dept. Auer, MPI for Legal History and Legal Theory. Uses the citeproc-js `range-label: column` extension for column pagination (enter `range-label: column` in Zotero's *Extra* field), which the CSL schema validator reports as an issue. |
| `zeitschrift-fur-rechtssoziologie.csl` | Harvard author-date style of the *Zeitschrift für Rechtssoziologie / The German Journal of Law and Society*, built from the journal's style guide and checked against the bibliography of Degens, ZfRSoz 2026 (doi:10.1515/zfrs-2026-3013). No fixed locale: renders German or English terms depending on the language chosen in Zotero. |

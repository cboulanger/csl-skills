// Builds the GitHub Pages site for the style archive into _site/.
//
//   node tools/build-site.mjs [--out _site] [--base-url https://cboulanger.github.io/csl-skills]
//
// For every styles/<name>.csl it:
//   - validates the style (schema + lint) and records the result,
//   - renders a preview with styles/test-data/<name>.json (or the skill's generic examples),
//   - copies the .csl file to _site/styles/<name>.csl (served as application/vnd.citationstyles.style+xml,
//     which the Zotero Connector intercepts to offer installation),
//   - writes _site/styles/<name>/index.html so that the style id URL resolves to a human-readable page,
// and writes _site/index.html and _site/styles.json.
//
// Exit code 1 if a style is not well-formed XML or citeproc cannot load it.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SaxesParser } from 'saxes';

const require = createRequire(import.meta.url);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const skillDir = path.join(root, 'plugins/csl/skills/csl-style');
const { render } = require('./src/render.js');
const { validateFile } = require('./src/validate.js');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const outDir = path.resolve(root, opt('--out', '_site'));
const repo = process.env.GITHUB_REPOSITORY || 'cboulanger/csl-skills';
const [owner, repoName] = repo.split('/');
const baseUrl = (opt('--base-url', process.env.SITE_BASE_URL || `https://${owner.toLowerCase()}.github.io/${repoName}`)).replace(/\/$/, '');
const branch = process.env.GITHUB_REF_NAME && !process.env.GITHUB_HEAD_REF ? process.env.GITHUB_REF_NAME : 'main';
const stylesDir = path.join(root, 'styles');
const schemaPath = path.join(skillDir, 'assets/schema/csl.rng');
const localeDirs = [path.join(skillDir, 'assets/locales')];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function parseInfo(xml) {
  const info = { titles: [], contributors: [], authors: [], categories: { format: null, fields: [] }, links: [] };
  const p = new SaxesParser({ xmlns: true });
  const stack = [];
  let text = '';
  let person = null;
  p.on('opentag', n => {
    stack.push(n.local);
    text = '';
    const a = k => n.attributes[k]?.value;
    if (stack.length === 1) { info.class = a('class'); info.defaultLocale = a('default-locale') || 'en-US'; }
    if (stack[1] !== 'info') return;
    if (n.local === 'author' || n.local === 'contributor') person = { role: n.local };
    if (n.local === 'category') {
      if (a('citation-format')) info.categories.format = a('citation-format');
      if (a('field')) info.categories.fields.push(a('field'));
    }
    if (n.local === 'link') info.links.push({ rel: a('rel'), href: a('href') });
    if (n.local === 'title') info._lang = a('xml:lang');
  });
  p.on('text', t => { text += t; });
  p.on('closetag', n => {
    const inInfo = stack[1] === 'info';
    const t = text.trim();
    if (inInfo && stack.length === 3) {
      if (n.local === 'title') info.titles.push(t);
      if (n.local === 'title-short') info.titleShort = t;
      if (n.local === 'id') info.id = t;
      if (n.local === 'summary') info.summary = t;
      if (n.local === 'updated') info.updated = t;
      if (n.local === 'rights') info.rights = t;
      if ((n.local === 'author' || n.local === 'contributor') && person) {
        (n.local === 'author' ? info.authors : info.contributors).push(person);
        person = null;
      }
    }
    if (inInfo && stack.length === 4 && person) {
      if (n.local === 'name') person.name = t;
      if (n.local === 'uri') person.uri = t;
    }
    stack.pop();
    text = '';
  });
  p.write(xml).close();
  info.title = info.titles[0] || '(untitled)';
  info.documentation = info.links.find(l => l.rel === 'documentation')?.href;
  info.template = info.links.find(l => l.rel === 'template')?.href;
  delete info._lang;
  return info;
}

function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }

async function buildStyle(file) {
  const name = path.basename(file, '.csl');
  const raw = fs.readFileSync(file, 'utf8');
  const xml = raw.replace(/^﻿/, '');
  const validation = await validateFile(file, schemaPath);
  if (!validation.wellFormed) return { name, fatal: `not well-formed XML: ${validation.errors[0]?.message}` };
  const info = parseInfo(xml);

  const dataFile = [path.join(stylesDir, 'test-data', `${name}.json`)].find(fs.existsSync) || path.join(skillDir, 'assets/test-data/examples.json');
  const citesFile = path.join(stylesDir, 'test-data', `${name}.citations.json`);
  let preview = null;
  let fatal = null;
  try {
    preview = render({
      styleXml: xml,
      items: readJson(dataFile),
      clusters: fs.existsSync(citesFile) ? readJson(citesFile) : null,
      localeDirs,
      mode: 'both',
    });
  } catch (e) {
    fatal = `citeproc could not load the style: ${e.message}`;
  }
  const stat = fs.statSync(file);
  return {
    name,
    file: `styles/${name}.csl`,
    url: `${baseUrl}/styles/${name}.csl`,
    page: `${baseUrl}/#${name}`,
    source: `https://github.com/${repo}/blob/${branch}/styles/${name}.csl`,
    size: stat.size,
    ...info,
    valid: validation.valid,
    issues: validation.errors.map(e => `${e.line != null ? `line ${e.line}: ` : ''}${e.message}`),
    warnings: validation.warnings.map(e => `${e.line != null ? `line ${e.line}: ` : ''}${e.message}`),
    testData: path.relative(root, dataFile),
    preview,
    fatal,
  };
}

const FORMAT_LABEL = { note: 'Footnotes', 'author-date': 'Author–date', numeric: 'Numeric', label: 'Label', author: 'Author' };

function styleCard(s) {
  const people = [...s.authors, ...s.contributors].map(p => p.name).filter(Boolean);
  const cites = (s.preview?.citations || []).slice(0, 8);
  const bib = (s.preview?.bibliography?.entries || []).slice(0, 8);
  const more = (s.preview?.bibliography?.entries || []).length - bib.length;
  const updated = s.updated ? new Date(s.updated) : null;
  const badges = [
    `<span class="badge">${esc(FORMAT_LABEL[s.categories.format] || s.categories.format || s.class)}</span>`,
    `<span class="badge">${esc(s.defaultLocale)}</span>`,
    ...s.categories.fields.map(f => `<span class="badge subtle">${esc(f)}</span>`),
    s.valid
      ? '<span class="badge ok" title="Valid against the CSL 1.0.2 schema">valid CSL 1.0.2</span>'
      : `<span class="badge warn" title="${esc(s.issues.join('\n'))}">schema warnings</span>`,
  ].join(' ');
  return `
  <article class="style" id="${esc(s.name)}" data-search="${esc([s.title, s.summary, s.name, ...s.categories.fields, s.defaultLocale, ...people].join(' ').toLowerCase())}">
    <header>
      <h2><a href="#${esc(s.name)}">${esc(s.title)}</a></h2>
      <div class="badges">${badges}</div>
    </header>
    ${s.summary ? `<p class="summary">${esc(s.summary)}</p>` : ''}
    <dl class="meta">
      ${people.length ? `<div><dt>By</dt><dd>${esc(people.join(', '))}</dd></div>` : ''}
      ${updated && !Number.isNaN(+updated) ? `<div><dt>Updated</dt><dd><time datetime="${esc(s.updated)}">${updated.toISOString().slice(0, 10)}</time></dd></div>` : ''}
      <div><dt>Style ID</dt><dd><code>${esc(s.id)}</code></dd></div>
      ${s.template ? `<div><dt>Based on</dt><dd><a href="${esc(s.template)}">${esc(s.template.replace(/^https?:\/\/(www\.)?zotero\.org\/styles\//, ''))}</a></dd></div>` : ''}
      ${s.documentation ? `<div><dt>Guide</dt><dd><a href="${esc(s.documentation)}">documentation</a></dd></div>` : ''}
    </dl>
    <div class="actions">
      <a class="button primary" href="styles/${esc(s.name)}.csl" title="Requires Zotero running and the Zotero Connector in this browser">Install in Zotero</a>
      <a class="button" href="styles/${esc(s.name)}.csl" download="${esc(s.name)}.csl">Download .csl</a>
      <button class="button copy" type="button" data-copy="${esc(s.url)}">Copy link</button>
      <a class="button ghost" href="${esc(s.source)}">Source</a>
    </div>
    ${!s.valid ? `<details class="issues"><summary>Schema validation notes (${s.issues.length})</summary><p>Zotero will ask for confirmation before installing this style, but it works. Details:</p><ul>${s.issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul></details>` : ''}
    ${s.preview ? `
    <details class="preview">
      <summary>Preview</summary>
      ${cites.length ? `<h3>${s.class === 'note' ? 'Footnotes' : 'Citations'}</h3><ol class="cites">${cites.map(c => `<li value="${c.noteIndex ?? c.index}">${c.html}</li>`).join('')}</ol>` : ''}
      ${bib.length ? `<h3>Bibliography</h3><div class="bib${s.preview.bibliography.hangingindent ? ' hanging' : ''}">${bib.map(e => e.html).join('\n')}</div>${more > 0 ? `<p class="muted">… and ${more} more entries in the test data.</p>` : ''}` : ''}
      <p class="muted">Rendered with citeproc-js (the engine Zotero uses) from <code>${esc(s.testData)}</code>.</p>
    </details>` : ''}
  </article>`;
}

function page(styles) {
  const generated = new Date().toISOString().slice(0, 10);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CSL Style Archive</title>
<meta name="description" content="Citation styles (CSL) for Zotero created with the csl-skills Claude Code plugin. One-click install.">
<style>
:root {
  --bg: #f7f7f5; --card: #ffffff; --text: #1d1d1b; --muted: #66665f; --border: #e2e1dc;
  --accent: #b5261e; --accent-text: #ffffff; --badge: #efeee9; --ok: #1f7a3d; --warn: #9a6400; --code: #f1f0ec;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #161615; --card: #1f1f1d; --text: #ecebe6; --muted: #a3a29b; --border: #34332f;
    --accent: #e0574c; --accent-text: #160b0a; --badge: #2b2a27; --ok: #67c58b; --warn: #e0b04f; --code: #2b2a27;
  }
}
:root[data-theme="dark"] {
  --bg: #161615; --card: #1f1f1d; --text: #ecebe6; --muted: #a3a29b; --border: #34332f;
  --accent: #e0574c; --accent-text: #160b0a; --badge: #2b2a27; --ok: #67c58b; --warn: #e0b04f; --code: #2b2a27;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
main, .top { max-width: 920px; margin: 0 auto; padding: 0 16px; }
.top { padding-top: 40px; padding-bottom: 8px; }
h1 { font-size: 1.9rem; margin: 0 0 .25rem; letter-spacing: -.01em; }
.lead { color: var(--muted); margin: 0 0 1.25rem; max-width: 65ch; }
a { color: var(--accent); }
code { background: var(--code); padding: .1em .35em; border-radius: 4px; font-size: .88em; word-break: break-all; }
.howto { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin: 0 0 24px; }
.howto section { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
.howto h2 { font-size: 1rem; margin: 0 0 .4rem; }
.howto ol, .howto p { margin: 0; padding-left: 1.2em; color: var(--muted); font-size: .93rem; }
.howto p { padding-left: 0; }
.howto pre { background: var(--code); padding: 8px 10px; border-radius: 6px; overflow-x: auto; font-size: .85rem; margin: .5rem 0 0; }
.search { width: 100%; padding: 10px 12px; font: inherit; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); margin-bottom: 16px; }
.style { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px; margin-bottom: 16px; }
.style:target { outline: 2px solid var(--accent); }
.style header { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: baseline; justify-content: space-between; }
.style h2 { font-size: 1.2rem; margin: 0; }
.style h2 a { color: inherit; text-decoration: none; }
.badges { display: flex; flex-wrap: wrap; gap: 6px; }
.badge { background: var(--badge); border-radius: 999px; padding: 1px 10px; font-size: .78rem; white-space: nowrap; }
.badge.subtle { color: var(--muted); }
.badge.ok { color: var(--ok); }
.badge.warn { color: var(--warn); }
.summary { margin: .6rem 0; }
.meta { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: .4rem 0 .9rem; font-size: .88rem; color: var(--muted); }
.meta div { display: flex; gap: 6px; min-width: 0; }
.meta dt { font-weight: 600; }
.meta dd { margin: 0; min-width: 0; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.button { display: inline-block; font: inherit; font-size: .92rem; padding: 7px 14px; border-radius: 8px; border: 1px solid var(--border); background: transparent; color: var(--text); text-decoration: none; cursor: pointer; }
.button:hover { border-color: var(--accent); }
.button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-text); font-weight: 600; }
.button.ghost { border-color: transparent; color: var(--muted); }
details { margin-top: 12px; border-top: 1px solid var(--border); padding-top: 10px; }
details summary { cursor: pointer; color: var(--muted); font-size: .92rem; }
details h3 { font-size: .95rem; margin: 1rem 0 .4rem; }
.cites { padding-left: 2.2em; margin: 0; }
.cites li { margin-bottom: .35rem; }
.bib .csl-entry { margin-bottom: .45rem; }
.bib.hanging .csl-entry { padding-left: 2em; text-indent: -2em; }
.bib .csl-left-margin { display: inline-block; min-width: 2.5em; }
.bib .csl-right-inline { display: inline; }
.issues ul { margin: .3rem 0 0; padding-left: 1.2em; font-size: .88rem; color: var(--muted); }
.muted { color: var(--muted); font-size: .85rem; }
footer { max-width: 920px; margin: 32px auto 40px; padding: 0 16px; color: var(--muted); font-size: .85rem; }
.toast { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); background: var(--text); color: var(--bg); padding: 8px 14px; border-radius: 8px; opacity: 0; transition: opacity .2s; pointer-events: none; }
.toast.show { opacity: 1; }
.empty { color: var(--muted); display: none; }
</style>
</head>
<body>
<div class="top">
  <h1>CSL Style Archive</h1>
  <p class="lead">Citation styles for Zotero, made and tested with the <a href="https://github.com/${esc(repo)}">csl-skills</a> Claude Code plugin. ${styles.length} style${styles.length === 1 ? '' : 's'}.</p>
  <div class="howto">
    <section>
      <h2>Install with one click</h2>
      <ol>
        <li>Start Zotero.</li>
        <li>Have the <a href="https://www.zotero.org/download/connectors">Zotero Connector</a> in this browser.</li>
        <li>Click <strong>Install in Zotero</strong> and confirm.</li>
      </ol>
    </section>
    <section>
      <h2>Install from a file</h2>
      <ol>
        <li>Click <strong>Download .csl</strong>.</li>
        <li>Zotero → Settings → Cite.</li>
        <li>Click <strong>+</strong> and pick the file.</li>
      </ol>
    </section>
    <section>
      <h2>Make your own</h2>
      <p>In Claude Code:</p>
      <pre>/plugin marketplace add ${esc(repo)}
/plugin install csl@csl-skills</pre>
    </section>
  </div>
  <input class="search" type="search" placeholder="Filter styles by name, field, language…" aria-label="Filter styles">
</div>
<main>
${styles.map(styleCard).join('\n')}
<p class="empty">No style matches the filter.</p>
</main>
<footer>
  Installing a style again with the same Style ID updates it in Zotero. Styles are licensed under their own terms (see each file, usually CC BY-SA 3.0).
  Machine-readable index: <a href="styles.json">styles.json</a>. Built ${generated}.
</footer>
<div class="toast" role="status" aria-live="polite"></div>
<script>
(() => {
  const input = document.querySelector('.search');
  const cards = [...document.querySelectorAll('.style')];
  const empty = document.querySelector('.empty');
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    let shown = 0;
    for (const c of cards) { const hit = !q || c.dataset.search.includes(q); c.hidden = !hit; shown += hit; }
    empty.style.display = shown ? 'none' : 'block';
  });
  const toast = document.querySelector('.toast');
  const show = msg => { toast.textContent = msg; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 1600); };
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); show('Link copied'); }
    catch { show(b.dataset.copy); }
  });
  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) { const d = t.querySelector('details.preview'); if (d) d.open = true; } }
})();
</script>
</body>
</html>
`;
}

function redirectPage(s) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(s.title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=../../#${esc(s.name)}">
<link rel="alternate" type="application/vnd.citationstyles.style+xml" href="../${esc(s.name)}.csl">
<style>body{font:16px/1.5 system-ui,sans-serif;margin:40px 16px;background:#fff;color:#1d1d1b}@media (prefers-color-scheme:dark){body{background:#161615;color:#ecebe6}a{color:#e0574c}}</style>
</head><body><p><a href="../../#${esc(s.name)}">${esc(s.title)}</a> — <a href="../${esc(s.name)}.csl">${esc(s.name)}.csl</a></p></body></html>
`;
}

async function main() {
  const files = fs.readdirSync(stylesDir).filter(f => f.endsWith('.csl')).sort().map(f => path.join(stylesDir, f));
  const styles = [];
  let failed = false;
  for (const f of files) {
    const s = await buildStyle(f);
    if (s.fatal) { console.error(`✖ ${path.relative(root, f)}: ${s.fatal}`); failed = true; }
    else {
      console.log(`${s.valid ? '✔' : '⚠'} ${path.relative(root, f)}${s.valid ? '' : ` — ${s.issues.length} schema issue(s), published with a warning`}`);
    }
    if (s.preview || !s.fatal) styles.push(s);
  }
  if (failed) process.exit(1);

  styles.sort((a, b) => a.title.localeCompare(b.title));
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'styles'), { recursive: true });
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  for (const s of styles) {
    fs.copyFileSync(path.join(stylesDir, `${s.name}.csl`), path.join(outDir, 'styles', `${s.name}.csl`));
    fs.mkdirSync(path.join(outDir, 'styles', s.name), { recursive: true });
    fs.writeFileSync(path.join(outDir, 'styles', s.name, 'index.html'), redirectPage(s));
  }
  fs.writeFileSync(path.join(outDir, 'index.html'), page(styles));
  fs.writeFileSync(path.join(outDir, 'styles.json'), JSON.stringify(styles.map(s => ({
    name: s.name, title: s.title, id: s.id, url: s.url, page: s.page, source: s.source, summary: s.summary || null,
    format: s.categories.format, fields: s.categories.fields, locale: s.defaultLocale, updated: s.updated || null,
    authors: s.authors.map(p => p.name), contributors: s.contributors.map(p => p.name), valid: s.valid, issues: s.issues,
  })), null, 2));
  console.log(`\nWrote ${path.relative(root, outDir)}/ with ${styles.length} style(s). Base URL: ${baseUrl}`);
}

main().catch(e => { console.error(e); process.exit(1); });

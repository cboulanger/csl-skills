#!/usr/bin/env node
/**
 * CSL style renderer (citeproc-js — the same engine Zotero uses).
 *
 * Renders citations and the bibliography for a CSL style against CSL-JSON
 * test data, so that an agent (or a human) can check what a style actually
 * produces after every edit.
 *
 * Usage:
 *   node render.cjs --style <style.csl> [options]
 *   node render.cjs <style.csl> [options]
 *
 * Options:
 *   --style <path>        CSL style file (or first positional argument)
 *   --data <path>         CSL-JSON test data (default: bundled assets/test-data/examples.json)
 *   --citations <path>    JSON file with explicit citation clusters (see below)
 *   --locales-dir <dir>   Directory with locales-xx-XX.xml (default: bundled assets/locales)
 *   --locale <tag>        Force a locale (e.g. en-US), overriding the style's default-locale
 *   --mode <mode>         citations | bibliography | both (default: both)
 *   --ids <id,...>        Only render these item IDs
 *   --format <fmt>        text | html | json (default: text)
 *   --compare <file>      Compare against a previous `--format json` output and list changes
 *   --offline             Never download missing locales
 *   --help
 *
 * Citation clusters file (optional) — an array of footnotes/in-text citations:
 *   [
 *     { "items": [ { "id": "item-1", "locator": "12", "label": "page" } ] },
 *     { "items": [ { "id": "item-1", "locator": "13" } ] },               // -> ibid
 *     { "items": [ { "id": "item-2" }, { "id": "item-3", "prefix": "vgl. " } ] }
 *   ]
 * Without it, every item is cited once, in order, one per footnote.
 *
 * Missing locales are downloaded once from the official CSL locales repository
 * and cached in ~/.cache/csl-style/locales (unless --offline).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const CSL = require('citeproc');

const HELP = `CSL style renderer (citeproc-js — the same engine Zotero uses).

Renders citations and the bibliography for a CSL style against CSL-JSON
test data, so that an agent (or a human) can check what a style actually
produces after every edit.

Usage:
  node render.cjs --style <style.csl> [options]
  node render.cjs <style.csl> [options]

Options:
  --style <path>        CSL style file (or first positional argument)
  --data <path>         CSL-JSON test data (default: bundled assets/test-data/examples.json)
  --citations <path>    JSON file with explicit citation clusters (see below)
  --locales-dir <dir>   Directory with locales-xx-XX.xml (default: bundled assets/locales)
  --locale <tag>        Force a locale (e.g. en-US), overriding the style's default-locale
  --mode <mode>         citations | bibliography | both (default: both)
  --ids <id,...>        Only render these item IDs
  --format <fmt>        text | html | json (default: text)
  --compare <file>      Compare against a previous \`--format json\` output and list changes
  --offline             Never download missing locales
  --help

Citation clusters file (optional) — an array of footnotes/in-text citations:
  [
    { "items": [ { "id": "item-1", "locator": "12", "label": "page" } ] },
    { "items": [ { "id": "item-1", "locator": "13" } ] },               // -> ibid
    { "items": [ { "id": "item-2" }, { "id": "item-3", "prefix": "vgl. " } ] }
  ]
Without it, every item is cited once, in order, one per footnote.

Missing locales are downloaded once from the official CSL locales repository
and cached in ~/.cache/csl-style/locales (unless --offline).`;

const SKILL_DIR = path.join(__dirname, '..');
const DEFAULTS = {
  data: path.join(SKILL_DIR, 'assets', 'test-data', 'examples.json'),
  localesDir: path.join(SKILL_DIR, 'assets', 'locales'),
};
const LOCALE_CACHE = path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'csl-style', 'locales');
const LOCALE_URL = tag => `https://raw.githubusercontent.com/citation-style-language/locales/master/locales-${tag}.xml`;

// Primary dialects, used when a style/item asks for a bare language ("de" -> "de-DE").
const PRIMARY_DIALECTS = {
  af: 'af-ZA', ar: 'ar', bg: 'bg-BG', ca: 'ca-AD', cs: 'cs-CZ', cy: 'cy-GB', da: 'da-DK', de: 'de-DE',
  el: 'el-GR', en: 'en-US', es: 'es-ES', et: 'et-EE', eu: 'eu', fa: 'fa-IR', fi: 'fi-FI', fr: 'fr-FR',
  he: 'he-IL', hr: 'hr-HR', hu: 'hu-HU', id: 'id-ID', is: 'is-IS', it: 'it-IT', ja: 'ja-JP', km: 'km-KH',
  ko: 'ko-KR', la: 'la', lt: 'lt-LT', lv: 'lv-LV', mn: 'mn-MN', nb: 'nb-NO', nl: 'nl-NL', nn: 'nn-NO',
  pl: 'pl-PL', pt: 'pt-PT', ro: 'ro-RO', ru: 'ru-RU', sk: 'sk-SK', sl: 'sl-SI', sr: 'sr-RS', sv: 'sv-SE',
  th: 'th-TH', tr: 'tr-TR', uk: 'uk-UA', vi: 'vi-VN', zh: 'zh-CN',
};

function normalizeLocale(tag) {
  if (!tag) return null;
  if (tag.includes('-')) return tag;
  return PRIMARY_DIALECTS[tag] || tag;
}

function parseArgs(argv) {
  const args = {
    style: null, data: null, citations: null, localesDir: null, locale: null,
    mode: 'both', ids: null, format: 'text', compare: null, offline: false, help: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '--style': args.style = argv[++i]; break;
      case '--data': args.data = argv[++i]; break;
      case '--citations': args.citations = argv[++i]; break;
      case '--locales-dir': args.localesDir = argv[++i]; break;
      case '--locale': args.locale = argv[++i]; break;
      case '--mode': args.mode = argv[++i]; break;
      case '--ids': args.ids = argv[++i].split(',').map(s => s.trim()).filter(Boolean); break;
      case '--format': args.format = argv[++i]; break;
      case '--compare': args.compare = argv[++i]; break;
      case '--offline': args.offline = true; break;
      case '--help': case '-h': args.help = true; break;
      default:
        if (a.startsWith('--')) { console.error(`Unknown argument: ${a}`); process.exit(2); }
        if (!args.style) args.style = a;
        else { console.error(`Unexpected argument: ${a}`); process.exit(2); }
    }
  }
  if (!['citations', 'bibliography', 'both'].includes(args.mode)) { console.error(`Invalid --mode: ${args.mode}`); process.exit(2); }
  if (!['text', 'html', 'json'].includes(args.format)) { console.error(`Invalid --format: ${args.format}`); process.exit(2); }
  return args;
}

// ── Locales ──────────────────────────────────────────────────────────────────

function findLocaleFile(dirs, tag) {
  for (const dir of dirs) {
    const p = path.join(dir, `locales-${tag}.xml`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function ensureLocales(tags, dirs, offline) {
  const missing = [];
  for (const tag of tags) {
    if (findLocaleFile(dirs, tag)) continue;
    if (offline || typeof fetch !== 'function') { missing.push(tag); continue; }
    try {
      const res = await fetch(LOCALE_URL(tag));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      fs.mkdirSync(LOCALE_CACHE, { recursive: true });
      fs.writeFileSync(path.join(LOCALE_CACHE, `locales-${tag}.xml`), xml);
    } catch (e) {
      missing.push(tag);
    }
  }
  return missing;
}

// ── Output helpers ───────────────────────────────────────────────────────────

const SUPERSCRIPT = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

function htmlToText(html) {
  return html
    .replace(/<sup>(\d+)<\/sup>/gi, (_, d) => d.split('').map(c => SUPERSCRIPT[c]).join(''))
    .replace(/<div class="csl-left-margin">([\s\S]*?)<\/div>/g, '$1 ')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+\n/g, '\n')
    .trim();
}

/**
 * Render a style. Returns a plain object (also used by the site builder).
 * @param {object} o
 * @param {string} o.styleXml
 * @param {object[]} o.items          CSL-JSON items
 * @param {object[]|null} [o.clusters] citation clusters
 * @param {string[]} o.localeDirs
 * @param {string|null} [o.forceLocale]
 * @param {'citations'|'bibliography'|'both'} [o.mode]
 * @param {string[]|null} [o.ids]
 */
function render(o) {
  const mode = o.mode || 'both';
  const itemMap = {};
  for (const item of o.items) itemMap[item.id] = item;
  let ids = o.ids ? o.ids.filter(id => itemMap[id]) : o.items.map(i => i.id);
  const unknownIds = o.ids ? o.ids.filter(id => !itemMap[id]) : [];
  ids = [...new Set(ids)];
  if (ids.length === 0) throw new Error('No items to render.');

  const styleLocale = (o.styleXml.match(/<style\b[^>]*\bdefault-locale="([^"]+)"/) || [])[1] || 'en-US';
  const sys = {
    retrieveLocale(lang) {
      const tag = normalizeLocale(lang);
      const p = findLocaleFile(o.localeDirs, tag) || findLocaleFile(o.localeDirs, 'en-US');
      return p ? fs.readFileSync(p, 'utf8') : false;
    },
    retrieveItem(id) { return itemMap[id]; },
  };
  const makeEngine = () => {
    const engine = new CSL.Engine(sys, o.styleXml, o.forceLocale || undefined, !!o.forceLocale);
    engine.setOutputFormat('html');
    return engine;
  };

  const result = {
    locale: o.forceLocale || styleLocale,
    class: null,
    itemCount: ids.length,
    unknownIds,
    citations: [],
    bibliography: null,
  };

  const engine = makeEngine();
  result.class = engine.opt.xclass;

  if (mode === 'citations' || mode === 'both') {
    engine.updateItems(ids);
    const clusters = o.clusters || ids.map(id => ({ items: [{ id }] }));
    const done = [];
    clusters.forEach((cluster, i) => {
      const citationID = `cit-${i + 1}`;
      const noteIndex = cluster.noteIndex != null ? cluster.noteIndex : i + 1;
      const citationItems = (cluster.items || []).map(ci => ({ ...ci }));
      try {
        const [, updated] = engine.processCitationCluster(
          { citationID, citationItems, properties: { noteIndex } },
          done.map(([cid, n]) => [cid, n]),
          [],
        );
        done.push([citationID, noteIndex]);
        // Earlier clusters can change (e.g. disambiguation); keep the latest text for each.
        for (const [index, html] of updated) {
          const entry = result.citations[index];
          if (entry) { entry.html = html; entry.text = htmlToText(html); }
          else result.citations[index] = { index: index + 1, noteIndex: null, ids: [], html, text: htmlToText(html) };
        }
        const mine = result.citations[done.length - 1];
        if (mine) { mine.noteIndex = noteIndex; mine.ids = citationItems.map(c => c.id); mine.input = cluster; }
      } catch (err) {
        done.push([citationID, noteIndex]);
        result.citations[done.length - 1] = {
          index: done.length, noteIndex, ids: citationItems.map(c => c.id), input: cluster,
          html: '', text: `[ERROR: ${err && err.message ? err.message : String(err)}]`, error: true,
        };
      }
    });
    result.citations = result.citations.filter(Boolean);
  }

  if (mode === 'bibliography' || mode === 'both') {
    const bibEngine = makeEngine();
    bibEngine.updateItems(ids);
    const bib = bibEngine.makeBibliography();
    if (bib) {
      const [meta, entries] = bib;
      result.bibliography = {
        entries: entries.map((html, i) => ({ id: meta.entry_ids[i][0], html: html.trim(), text: htmlToText(html) })),
        hangingindent: !!meta.hangingindent,
        entryspacing: meta.entryspacing,
        linespacing: meta.linespacing,
      };
    } else {
      result.bibliography = { entries: [], note: 'This style has no <bibliography> element.' };
    }
  }
  return result;
}

function compare(prev, cur) {
  const changes = [];
  const byKey = list => new Map((list || []).map(c => [`${c.index}`, c]));
  const pc = byKey(prev.citations), cc = byKey(cur.citations);
  for (const [k, c] of cc) {
    const p = pc.get(k);
    if (!p) changes.push({ where: `citation [${k}]`, before: null, after: c.text });
    else if (p.text !== c.text) changes.push({ where: `citation [${k}] ${c.ids.join(', ')}`, before: p.text, after: c.text });
  }
  const pb = new Map(((prev.bibliography || {}).entries || []).map(e => [e.id, e.text]));
  const cb = new Map(((cur.bibliography || {}).entries || []).map(e => [e.id, e.text]));
  for (const [id, t] of cb) {
    if (!pb.has(id)) changes.push({ where: `bibliography ${id}`, before: null, after: t });
    else if (pb.get(id) !== t) changes.push({ where: `bibliography ${id}`, before: pb.get(id), after: t });
  }
  for (const [id, t] of pb) if (!cb.has(id)) changes.push({ where: `bibliography ${id}`, before: t, after: null });
  return changes;
}

function printText(meta, result, fmt) {
  const field = fmt === 'html' ? 'html' : 'text';
  const hr = '─'.repeat(72);
  const hr2 = '═'.repeat(72);
  console.log(hr2);
  console.log(`  Style:  ${meta.style}`);
  console.log(`  Data:   ${meta.data}${meta.citations ? `\n  Cites:  ${meta.citations}` : ''}`);
  console.log(`  Class:  ${result.class}  |  Locale: ${result.locale}  |  Items: ${result.itemCount}`);
  if (result.unknownIds.length) console.log(`  WARNING unknown ids: ${result.unknownIds.join(', ')}`);
  console.log(hr2);
  if (result.citations.length) {
    console.log(`\n  CITATIONS (${result.class === 'note' ? 'one footnote per cluster' : 'in-text, in order'})\n${hr}`);
    for (const c of result.citations) {
      const item = meta.itemMap[c.ids[0]] || {};
      const label = c.ids.length > 1 ? c.ids.join(' + ') : `[${item.type || '?'}] ${item.title || c.ids[0] || ''}`;
      const extra = c.input && c.input.items ? c.input.items.filter(i => i.locator).map(i => `loc ${i.label ? i.label + ' ' : ''}${i.locator}`).join(', ') : '';
      console.log(`\n  [${c.noteIndex ?? c.index}] ${label}${extra ? `  (${extra})` : ''}`);
      console.log(`       ${c[field]}`);
    }
  }
  if (result.bibliography) {
    console.log(`\n\n  BIBLIOGRAPHY\n${hr}`);
    if (result.bibliography.note) console.log(`\n  ${result.bibliography.note}`);
    for (const e of result.bibliography.entries) console.log(`\n  • ${e[field]}`);
  }
  console.log('\n' + hr2);
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help || !args.style) {
    console.log(HELP);
    process.exit(args.help ? 0 : 2);
  }
  const dataPath = args.data || DEFAULTS.data;
  for (const p of [args.style, dataPath, args.citations].filter(Boolean)) {
    if (!fs.existsSync(p)) { console.error(`Error: file not found: ${p}`); process.exit(1); }
  }
  const styleXml = fs.readFileSync(args.style, 'utf8').replace(/^﻿/, '');
  let items;
  try { items = JSON.parse(fs.readFileSync(dataPath, 'utf8')); }
  catch (e) { console.error(`Error: ${dataPath} is not valid JSON: ${e.message}`); process.exit(1); }
  if (!Array.isArray(items)) items = items.items || Object.values(items);
  const clusters = args.citations ? JSON.parse(fs.readFileSync(args.citations, 'utf8')) : null;

  const localeDirs = [args.localesDir, DEFAULTS.localesDir, LOCALE_CACHE].filter(Boolean);
  const styleLocale = (styleXml.match(/<style\b[^>]*\bdefault-locale="([^"]+)"/) || [])[1];
  const wanted = new Set(['en-US']);
  for (const t of [args.locale, styleLocale, ...items.map(i => i.language)]) {
    const n = normalizeLocale(t);
    if (n && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(n)) wanted.add(n);
  }
  const missing = await ensureLocales([...wanted], localeDirs, args.offline);
  const hardMissing = missing.filter(t => t === normalizeLocale(args.locale || styleLocale));
  if (hardMissing.length) console.error(`Warning: locale ${hardMissing.join(', ')} not found; falling back to en-US.`);

  let result;
  try {
    result = render({ styleXml, items, clusters, localeDirs, forceLocale: args.locale, mode: args.mode, ids: args.ids });
  } catch (e) {
    console.error(`Error: citeproc could not process the style: ${e && e.message ? e.message : e}`);
    process.exit(1);
  }

  const meta = { style: args.style, data: dataPath, citations: args.citations, itemMap: Object.fromEntries(items.map(i => [i.id, i])) };

  if (args.compare) {
    const prev = JSON.parse(fs.readFileSync(args.compare, 'utf8'));
    const changes = compare(prev, result);
    if (args.format === 'json') { console.log(JSON.stringify({ changes }, null, 2)); return; }
    if (!changes.length) { console.log('No changes compared to ' + args.compare); return; }
    console.log(`${changes.length} change(s) compared to ${args.compare}:\n`);
    for (const c of changes) {
      console.log(`  ${c.where}`);
      console.log(`    - ${c.before ?? '(none)'}`);
      console.log(`    + ${c.after ?? '(none)'}\n`);
    }
    return;
  }

  if (args.format === 'json') {
    console.log(JSON.stringify({ style: args.style, data: dataPath, ...result }, null, 2));
  } else {
    printText(meta, result, args.format);
  }
  if (result.citations.some(c => c.error)) process.exit(1);
}

if (require.main === module) {
  main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
}

module.exports = { render, htmlToText, normalizeLocale };

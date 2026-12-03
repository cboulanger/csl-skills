#!/usr/bin/env node
/**
 * CSL style validator.
 *
 * Checks one or more .csl files for:
 *   1. XML well-formedness
 *   2. Validity against the CSL 1.0.2 RELAX NG schema (bundled, pure JS — no Java needed)
 *   3. Style-level lint checks the schema cannot express
 *      (undefined / unused / duplicate macros, missing self link, id mismatches, BOM, …)
 *
 * Usage:
 *   node validate.cjs <style.csl> [more.csl ...] [--json] [--warn-only] [--schema <csl.rng>]
 *
 * Exit code: 0 if every file is valid (warnings allowed), 1 otherwise.
 * With --warn-only, schema/lint errors are reported but the exit code is 0
 * (well-formedness errors still fail).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const salve = require('salve-annos');
const { SaxesParser } = require('saxes');

const CSL_NS = 'http://purl.org/net/xbiblio/csl';

function parseArgs(argv) {
  const args = { files: [], json: false, warnOnly: false, schema: null, help: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--warn-only') args.warnOnly = true;
    else if (a === '--schema') args.schema = argv[++i];
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a.startsWith('--')) { console.error(`Unknown option: ${a}`); process.exit(2); }
    else args.files.push(a);
  }
  return args;
}

function defaultSchemaPath() {
  const candidates = [
    path.join(__dirname, '..', 'assets', 'schema', 'csl.rng'),
    path.join(__dirname, 'csl.rng'),
  ];
  return candidates.find(p => fs.existsSync(p)) || candidates[0];
}

let patternPromise = null;
function loadPattern(schemaPath) {
  if (!patternPromise) {
    patternPromise = salve.convertRNGToPattern(pathToFileURL(path.resolve(schemaPath)))
      .then(r => r.pattern);
  }
  return patternPromise;
}

/** Make salve's error messages readable. */
function describeError(err, ctx) {
  const msg = String(err.msg || err.message || err);
  const names = (typeof err.getNames === 'function' ? err.getNames() : []).map(n => {
    const s = n.toString ? n.toString() : String(n);
    const m = s.match(/"name":"([^"]+)"/);
    return m ? m[1] : s;
  }).filter(Boolean);
  if (ctx.kind === 'attr') {
    if (/invalid attribute value/.test(msg)) {
      return `invalid value for attribute ${ctx.attr}="${ctx.value}" on <${ctx.element}>`;
    }
    if (/attribute not allowed/.test(msg)) {
      return `attribute "${ctx.attr}" is not allowed on <${ctx.element}>`;
    }
  }
  if (/tag not allowed here/.test(msg)) return `element <${ctx.element}> is not allowed here${ctx.parent ? ` (inside <${ctx.parent}>)` : ''}`;
  if (/tag required/.test(msg)) return `missing required element <${names.join('|')}>${ctx.element ? ` in <${ctx.element}>` : ''}`;
  if (/attribute missing/.test(msg) || /required attribute/.test(msg)) return `<${ctx.element}> is missing required attribute ${names.join('|')}`;
  if (msg === '' || /must choose either/.test(msg)) {
    if (!names.length) return null; // follow-up noise after an attribute error
    return `<${ctx.element || ctx.parent}> must contain one of: ${names.map(n => `<${n}>`).join(', ')}`;
  }
  if (/text not allowed here/.test(msg)) return `text content is not allowed in <${ctx.element}>`;
  return `${msg}${names.length ? ': ' + names.join(', ') : ''}${ctx.element ? ` (at <${ctx.element}>)` : ''}`;
}

async function schemaCheck(file, xml, schemaPath) {
  const pattern = await loadPattern(schemaPath);
  const walker = pattern.newWalker();
  const errors = [];
  const wellFormed = [];
  const parser = new SaxesParser({ xmlns: true, position: true });
  const stack = [];
  const seen = new Set();

  const fire = (ctx, name, ...params) => {
    const res = walker.fireEvent(name, params);
    if (!res) return;
    for (const e of res) {
      const text = describeError(e, ctx);
      if (!text) continue;
      const key = `${parser.line}:${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      errors.push({ line: parser.line, column: parser.column, message: text });
    }
  };

  let text = '';
  const flush = () => {
    if (text.trim()) fire({ element: stack[stack.length - 1] }, 'text', text);
    text = '';
  };

  parser.on('error', e => { wellFormed.push({ line: parser.line, column: parser.column, message: e.message }); });
  parser.on('opentag', node => {
    flush();
    const parent = stack[stack.length - 1];
    stack.push(node.local);
    fire({ element: node.local, parent }, 'enterStartTag', node.uri, node.local);
    for (const a of Object.values(node.attributes)) {
      if (a.prefix === 'xmlns' || a.name === 'xmlns') continue;
      fire({ kind: 'attr', element: node.local, attr: a.name, value: a.value }, 'attributeNameAndValue', a.uri, a.local, a.value);
    }
    fire({ element: node.local, parent }, 'leaveStartTag');
  });
  parser.on('closetag', node => {
    flush();
    stack.pop();
    fire({ element: node.local, parent: stack[stack.length - 1] }, 'endTag', node.uri, node.local);
  });
  parser.on('text', t => { text += t; });
  parser.on('cdata', t => { text += t; });

  try {
    parser.write(xml).close();
  } catch (e) {
    if (!wellFormed.length) wellFormed.push({ line: parser.line, column: parser.column, message: e.message });
  }
  if (!wellFormed.length) {
    const end = walker.end();
    if (end) for (const e of end) {
      const t = describeError(e, {});
      if (t) errors.push({ line: null, column: null, message: t });
    }
  }
  return { wellFormed, errors };
}

/** Lint checks on a lightweight DOM built with saxes. */
function lint(xml) {
  const warnings = [];
  const errors = [];
  const parser = new SaxesParser({ xmlns: true, position: true });
  const macrosDefined = new Map();
  const macroCalls = [];
  const info = { id: null, selfLink: null, title: null, updated: null };
  const stack = [];
  let text = '';
  let rootNs = null;
  let rootAttrs = {};

  parser.on('opentag', node => {
    const parent = stack[stack.length - 1];
    stack.push(node.local);
    text = '';
    const attr = n => (node.attributes[n] ? node.attributes[n].value : undefined);
    if (stack.length === 1) {
      rootNs = node.uri;
      rootAttrs = Object.fromEntries(Object.values(node.attributes).map(a => [a.name, a.value]));
    }
    if (node.local === 'macro' && parent === 'style') {
      const name = attr('name');
      if (macrosDefined.has(name)) errors.push({ line: parser.line, message: `macro "${name}" is defined more than once (first at line ${macrosDefined.get(name)})` });
      else macrosDefined.set(name, parser.line);
    }
    if (attr('macro') !== undefined && (node.local === 'text' || node.local === 'key')) {
      macroCalls.push({ name: attr('macro'), line: parser.line });
    }
    if (node.local === 'link' && parent === 'info' && attr('rel') === 'self') info.selfLink = attr('href');
  });
  parser.on('text', t => { text += t; });
  parser.on('closetag', node => {
    const parent = stack[stack.length - 2];
    if (parent === 'info') {
      if (node.local === 'id') info.id = text.trim();
      if (node.local === 'title') info.title = text.trim();
      if (node.local === 'updated') info.updated = text.trim();
    }
    stack.pop();
    text = '';
  });
  parser.on('error', () => {});
  try { parser.write(xml).close(); } catch (_) { /* reported by schemaCheck */ }

  if (xml.charCodeAt(0) === 0xFEFF) warnings.push({ line: 1, message: 'file starts with a byte-order mark (BOM); Zotero accepts it, but the CSL repository does not' });
  if (rootNs && rootNs !== CSL_NS) errors.push({ line: 1, message: `root element must be in namespace ${CSL_NS}` });
  if (rootAttrs.version && rootAttrs.version !== '1.0') errors.push({ line: 1, message: `version must be "1.0" (found "${rootAttrs.version}")` });

  for (const call of macroCalls) {
    if (!macrosDefined.has(call.name)) errors.push({ line: call.line, message: `macro "${call.name}" is called but never defined — citeproc will fail to load the style` });
  }
  const called = new Set(macroCalls.map(c => c.name));
  for (const [name, line] of macrosDefined) {
    if (!called.has(name)) warnings.push({ line, message: `macro "${name}" is defined but never used` });
  }
  if (!info.selfLink) warnings.push({ line: null, message: 'no <link rel="self"> in <info>' });
  else if (info.id && info.selfLink !== info.id) warnings.push({ line: null, message: `<link rel="self"> (${info.selfLink}) differs from <id> (${info.id})` });
  if (info.updated && Number.isNaN(Date.parse(info.updated))) errors.push({ line: null, message: `<updated> is not a valid timestamp: ${info.updated}` });

  return { errors, warnings, info };
}

async function validateFile(file, schemaPath) {
  const raw = fs.readFileSync(file, 'utf8');
  const xml = raw.replace(/^﻿/, '');
  const { wellFormed, errors: schemaErrors } = await schemaCheck(file, xml, schemaPath);
  const l = wellFormed.length ? { errors: [], warnings: [], info: {} } : lint(raw);
  return {
    file,
    title: l.info.title || null,
    id: l.info.id || null,
    wellFormed: wellFormed.length === 0,
    valid: wellFormed.length === 0 && schemaErrors.length === 0 && l.errors.length === 0,
    errors: [
      ...wellFormed.map(e => ({ ...e, kind: 'xml' })),
      ...schemaErrors.map(e => ({ ...e, kind: 'schema' })),
      ...l.errors.map(e => ({ ...e, kind: 'lint' })),
    ],
    warnings: l.warnings.map(e => ({ ...e, kind: 'lint' })),
  };
}

function printResult(r) {
  const status = r.valid ? 'VALID' : (r.wellFormed ? 'INVALID' : 'NOT WELL-FORMED');
  console.log(`${r.valid ? '✔' : '✖'} ${r.file}: ${status}${r.title ? `  (${r.title})` : ''}`);
  for (const e of r.errors) console.log(`   error   ${e.line != null ? `line ${e.line}` : '        '}  [${e.kind}] ${e.message}`);
  for (const w of r.warnings) console.log(`   warning ${w.line != null ? `line ${w.line}` : '        '}  [${w.kind}] ${w.message}`);
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help || args.files.length === 0) {
    console.log('Usage: node validate.cjs <style.csl> [...] [--json] [--warn-only] [--schema <csl.rng>]');
    process.exit(args.help ? 0 : 2);
  }
  const schemaPath = args.schema || defaultSchemaPath();
  const results = [];
  for (const f of args.files) {
    if (!fs.existsSync(f)) { results.push({ file: f, valid: false, wellFormed: false, errors: [{ kind: 'io', message: 'file not found' }], warnings: [] }); continue; }
    results.push(await validateFile(f, schemaPath));
  }
  if (args.json) console.log(JSON.stringify(results, null, 2));
  else results.forEach(printResult);

  const hardFail = results.some(r => !r.wellFormed);
  const anyInvalid = results.some(r => !r.valid);
  process.exit(hardFail || (anyInvalid && !args.warnOnly) ? 1 : 0);
}

if (require.main === module) {
  main().catch(e => { console.error(e && e.stack || e); process.exit(2); });
}

module.exports = { validateFile };

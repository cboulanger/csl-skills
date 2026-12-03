// Smoke tests for the plugin scripts, templates and archive.
//   npm test
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const skill = path.join(root, 'plugins/csl/skills/csl-style');
const node = (script, ...args) => execFileSync(process.execPath, [path.join(skill, 'scripts', script), ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
let failures = 0;
const check = (name, fn) => {
  try { fn(); console.log(`✔ ${name}`); }
  catch (e) { failures++; console.log(`✖ ${name}\n${(e.stdout || '') + (e.stderr || '') || e.message}`); }
};

// 1. Manifests are valid JSON and point at existing directories.
check('marketplace.json and plugin.json', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin/marketplace.json'), 'utf8'));
  for (const p of m.plugins) {
    const dir = path.join(root, p.source);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, '.claude-plugin/plugin.json'), 'utf8'));
    if (manifest.name !== p.name) throw new Error(`entry name ${p.name} != plugin.json name ${manifest.name}`);
  }
});

// 2. Templates must be fully valid and render without errors.
const templates = fs.readdirSync(path.join(skill, 'assets/templates')).filter(f => f.endsWith('.csl'));
for (const t of templates) {
  const file = path.join(skill, 'assets/templates', t);
  check(`template ${t} validates`, () => node('validate.cjs', file));
  check(`template ${t} renders`, () => node('render.cjs', file, '--citations', path.join(skill, 'assets/test-data/citations-example.json'), '--offline'));
}

// 3. The validator must reject a broken style.
check('validator rejects invalid style', () => {
  const tmp = path.join(fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || '/tmp', 'csl-')), 'bad.csl');
  fs.writeFileSync(tmp, fs.readFileSync(path.join(skill, 'assets/templates/note.csl'), 'utf8').replace('variable="title"', 'variable="titel"'));
  let failed = false;
  try { node('validate.cjs', tmp); } catch (e) { failed = /titel/.test(e.stdout); }
  if (!failed) throw new Error('invalid variable "titel" was not reported');
});

// 4. Archived styles: must be well-formed and loadable by citeproc (schema issues are warnings).
for (const f of fs.readdirSync(path.join(root, 'styles')).filter(f => f.endsWith('.csl'))) {
  const style = path.join(root, 'styles', f);
  const data = path.join(root, 'styles/test-data', f.replace(/\.csl$/, '.json'));
  check(`archive ${f} is well-formed`, () => node('validate.cjs', style, '--warn-only'));
  check(`archive ${f} renders`, () => node('render.cjs', style, ...(fs.existsSync(data) ? ['--data', data] : []), '--offline'));
}

if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nAll checks passed');

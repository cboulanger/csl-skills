// Bundles the skill's helper scripts into dependency-free CommonJS files,
// so that the installed plugin only needs Node.js (no `npm install`).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outdir = path.join(root, 'plugins/csl/skills/csl-style/scripts');

for (const name of ['validate', 'render']) {
  await build({
    entryPoints: [path.join(root, 'tools/src', `${name}.js`)],
    outfile: path.join(outdir, `${name}.cjs`),
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'cjs',
    minify: true,
    legalComments: 'eof',
    banner: { js: `// GENERATED FILE — edit tools/src/${name}.js in https://github.com/cboulanger/csl-skills and run \`npm run build:scripts\`.\n// Bundles third-party code: ${name === 'render' ? 'citeproc-js (CPAL-1.0 OR AGPL-3.0, https://github.com/Juris-M/citeproc-js)' : 'salve-annos (MPL-2.0, https://github.com/lddubeau/salve), saxes (ISC, https://github.com/lddubeau/saxes)'}.` },
    logLevel: 'warning',
  });
  console.log(`built ${path.relative(root, path.join(outdir, name + '.cjs'))}`);
}

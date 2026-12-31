// Bundles the game into one self-contained file: thrustline.html.
// three.js goes in its own minified script; the game's code stays readable.
//   node build.mjs            build thrustline.html
//   node build.mjs --dev      also build the model viewer into dev/out/
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const p = (...s) => join(root, ...s);
const dev = process.argv.includes('--dev');

const globalThree = {
  name: 'three-global',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'three-global' }));
    b.onLoad({ filter: /.*/, namespace: 'three-global' }, () => ({ contents: 'module.exports = globalThis.THREE;', loader: 'js' }));
  },
};

const bundle = async (entry, extra = {}) => {
  const r = await build({
    entryPoints: [p(entry)], bundle: true, write: false, format: 'iife', target: 'es2022',
    loader: { '.css': 'text', '.glsl': 'text' }, legalComments: 'none', logLevel: 'warning', tsconfigRaw: '{}', ...extra,
  });
  return r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
};

// 'worker:fields' imports src/world/fields.js bundled as a string of code
const workers = {
  name: 'worker-source',
  setup(b) {
    b.onResolve({ filter: /^worker:/ }, (a) => ({ path: a.path.slice(7), namespace: 'worker-source' }));
    b.onLoad({ filter: /.*/, namespace: 'worker-source' }, async (a) => ({ contents: await bundle(`src/world/${a.path}.js`, { plugins: [globalThree] }), loader: 'text' }));
  },
};

const font = async (pkg, file) => (await readFile(p('node_modules/@fontsource', pkg, 'files', file))).toString('base64');
const face = (family, weight, b64) =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${b64}) format("woff2")}`;

const fonts = (await Promise.all([
  ['B612', 400, 'b612', 'b612-latin-400-normal.woff2'],
  ['B612', 700, 'b612', 'b612-latin-700-normal.woff2'],
  ['B612 Mono', 400, 'b612-mono', 'b612-mono-latin-400-normal.woff2'],
  ['B612 Mono', 700, 'b612-mono', 'b612-mono-latin-700-normal.woff2'],
  ['Barlow Condensed', 500, 'barlow-condensed', 'barlow-condensed-latin-500-normal.woff2'],
  ['Barlow Condensed', 700, 'barlow-condensed', 'barlow-condensed-latin-700-normal.woff2'],
].map(async ([fam, w, pkg, f]) => face(fam, w, await font(pkg, f))))).join('\n');

const three = await bundle('src/lib/three-lib.js', { minify: true, globalName: 'THREE' });

// The licences of what is built in travel with the file.
const licence = async (pkg) => (await readFile(p(`node_modules/${pkg}/LICENSE`), 'utf8')).replaceAll('*/', '* /').trim();
const ofl = await licence('@fontsource/b612'), owners = (await Promise.all(['b612', 'barlow-condensed'].map((f) => licence(`@fontsource/${f}`)))).map((t) => t.match(/^Copyright.*?\)/)[0]);
const fontNote = `/*\nFonts: B612, B612 Mono and Barlow Condensed\n${owners.join('\n')}\n\n${ofl.slice(ofl.indexOf('This Font Software'))}\n*/`, threeNote = `/*\nthree.js r187, https://threejs.org\n${await licence('three')}\n*/`;

const page = async (template, entry) => {
  const html = await readFile(p(template), 'utf8');
  const css = (await Promise.all(['src/ui/style.css', 'src/ui/camp.css', 'src/ui/bridge.css'].map((f) => readFile(p(f), 'utf8').catch(() => '')))).join('\n');
  const game = await bundle(entry, { plugins: [globalThree, workers] });
  const put = (s, k, v) => s.replace(k, () => v);
  let out = put(html, '/*FONTS*/', `${fontNote}\n${fonts}`);
  out = put(out, '/*STYLE*/', css);
  out = put(out, '/*THREE*/', `${threeNote}\n${three}\nglobalThis.THREE = THREE;`);
  return put(out, '/*GAME*/', game);
};

if (dev) {
  await mkdir(p('dev/out'), { recursive: true });
  for (const v of ['viewer', 'world', 'play', 'fire']) await writeFile(p(`dev/out/${v}.html`), await page(`dev/${v}.template.html`, `dev/${v}.js`));
  await writeFile(p('dev/out/three.js'), `${three}\nglobalThis.THREE = THREE;`); await writeFile(p('dev/out/listen.js'), await bundle('dev/listen.js', { plugins: [globalThree, workers] }));
}
if (!process.argv.includes('--viewer-only')) {
  const out = await page('src/index.template.html', 'src/main.js');
  await writeFile(p('thrustline.html'), out);
  console.log(`thrustline.html  ${(out.length / 1024).toFixed(0)} KB`);
}

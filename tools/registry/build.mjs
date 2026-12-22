#!/usr/bin/env node
/* Builds the shadcn registry — source-copy items, computed from the code.
 *
 *   node tools/registry/build.mjs            → registry.json (repo root), and the per-module `exports` of
 *                                              packages/ui/package.json (package-exports.mjs)
 *   node tools/registry/build.mjs --static   → …then `shadcn build` into apps/docs/public/r (served at /ui/r)
 *   node tools/registry/build.mjs --static --url http://localhost:4500/r --out /tmp/r
 *                                            → a static registry for another host (local testing); the
 *                                              committed registry.json is left alone
 *   node tools/registry/build.mjs --check    → fail if the committed files are stale (CI)
 *
 * Items (see graph.mjs for how library modules are grouped and their dependencies computed from imports):
 *   bl-ui            registry:style — the tokens (tokens.css → cssVars.theme) and framework CSS (styles.css → css).
 *                    Every other item depends on it. No npm package is installed.
 *   bl-theme         registry:theme — the iOS palette (theme.css), opt-in.
 *   <component>      registry:ui / registry:lib — the module's real source, installed at components/ui/… or lib/….
 *                    registryDependencies point at our own items by URL (never shadcn's stock ones of the same name).
 *   <block>          registry:block — registry/blocks/<slug>/meta.json; files land in components/blocks/<slug>/.
 *                    A block may import another's entry by ../<slug>/page; that block becomes a registryDependency.
 *   library-<name>   registry:item — a whole library of the plan (apps/docs/src/site/libraries.ts), named by its entry
 *                    (`library-audio`; `library-ui` is the core): no files of its own, every item of the library as a
 *                    registryDependency.
 *
 * UI SDK and docstream are not copied: the package ships them (`@brett_lamy/ui/sdk/…`, `@brett_lamy/ui/docstream/…`),
 * so an item whose files use either installs `@brett_lamy/ui` from npm, and `--static` writes each copied file with its
 * `@ui-sdk/…` imports spelled `@brett_lamy/ui/sdk/…`.
 *
 * This also writes what the npm package's entries are made from (package-exports.mjs): the `exports` and `imports` of
 * packages/ui/package.json, the library entries (packages/ui/src/libraries/<entry>.ts) and the UI SDK entries
 * (packages/ui/src/sdk/…).
 */
import { posix } from 'node:path';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import postcss from 'postcss';
import ts from 'typescript';
import { ROOT, SRC, buildGraph, importsOf, isPackageSpecifier, isUpstreamSdkSpecifier, sdkSpecifier, uiVersion, resolveModule, npmVersion, moduleExports } from './graph.mjs';
import { ENTRY_LIBRARIES, HAND_ENTRY, LIBRARIES, ROOT_LIBRARIES, carriedBy, libraryEntries, libraryModules, libraryOf, packageModules, sdkShims, withPackageExports } from './package-exports.mjs';
import { onePathErrors } from './one-path.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const PROD_URL = 'https://blamy.github.io/ui/r';
const URL_BASE = (opt('--url') || PROD_URL).replace(/\/$/, '');
const OUT = resolve(ROOT, opt('--out') || 'apps/docs/public/r');
const CHECK = flag('--check');

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));
const rel = (p) => relative(ROOT, p).split('\\').join('/');
const itemUrl = (name) => `${URL_BASE}/${name}.json`;
const BASE_ITEM = itemUrl('bl-ui');

const errors = [];
const written = [];
function emit(path, content) {
  const abs = join(ROOT, path);
  const current = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
  if (current === content) return;
  if (CHECK) {
    errors.push(`${path} is stale — run \`pnpm registry\``);
    return;
  }
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
  written.push(path);
}
/** A folder that holds exactly these generated files (path under it → content): written, and anything else in it removed. */
function emitFolder(dir, files) {
  const wanted = new Map(files);
  for (const [file, content] of wanted) emit(`${dir}/${file}`, content);
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return;
  for (const file of readdirSync(abs, { recursive: true, encoding: 'utf8' }).map((f) => f.split('\\').join('/'))) {
    if (wanted.has(file) || !/\.tsx?$/.test(file)) continue;
    if (CHECK) errors.push(`${dir}/${file} is not a generated file any more — run \`pnpm registry\``);
    else { rmSync(join(abs, file)); written.push(`${dir}/${file} (removed)`); }
  }
}

/* ── CSS → the registry's `css` object ── */
// Converts a stylesheet to shadcn's nested-object form: rules → { selector: { prop: value } }, at-rules with a body →
// { '@name params': { … } }. Imports, layer-order statements and `@source` are skipped (the app owns those).
function cssToRegistry(css) {
  // A stylesheet can open the same at-rule, or repeat a selector, any number of times.
  const merge = (into, from) => {
    for (const [key, value] of Object.entries(from)) {
      const both = typeof value === 'object' && typeof into[key] === 'object';
      into[key] = both ? merge(into[key], value) : value;
    }
    return into;
  };
  const convert = (container) => {
    const out = {};
    container.each((node) => {
      if (node.type === 'decl') out[node.prop] = node.important ? `${node.value} !important` : node.value;
      else if (node.type === 'rule') {
        const selector = node.selector.replace(/\s+/g, ' ');
        out[selector] = merge(out[selector] ?? {}, convert(node));
      } else if (node.type === 'atrule') {
        if (['import', 'source', 'plugin', 'theme'].includes(node.name)) return;
        if (!node.nodes) {
          if (node.name === 'custom-variant') out[`@custom-variant ${node.params}`] = {};
          return; // `@layer a, b;`
        }
        const key = `@${node.name} ${node.params}`.trim();
        out[key] = merge(out[key] ?? {}, convert(node));
      }
    });
    return out;
  };
  return convert(postcss.parse(css));
}

// All of the stylesheet has to reach the base item: it's how a copied part gets its classes.
function checkCssArrived(css, converted) {
  const walk = (container, out, where) =>
    container.each((node) => {
      if (node.type !== 'rule' && (node.type !== 'atrule' || !node.nodes || ['import', 'source', 'plugin', 'theme'].includes(node.name))) return;
      const key = node.type === 'rule' ? node.selector.replace(/\s+/g, ' ') : `@${node.name} ${node.params}`.trim();
      if (!out[key]) errors.push(`packages/ui/src/styles.css: "${where}${key}" didn't reach the bl-ui item`);
      else walk(node, out[key], `${where}${key} > `);
    });
  walk(postcss.parse(css), converted, '');
}

/* ── bl-ui: the base item — tokens and framework CSS ── */
// Colors shadcn's own theme already maps (`--color-background: var(--background)` …): left out, they belong to the app.
const SHADCN_COLORS = /^color-(background|foreground|card|card-foreground|popover|popover-foreground|primary|primary-foreground|secondary|secondary-foreground|muted|muted-foreground|accent|accent-foreground|destructive|border|input|ring|chart-\d|sidebar(-[a-z-]+)?)$/;
function themeVars() {
  const css = read('packages/ui/src/tokens.css');
  const vars = {};
  for (const block of css.matchAll(/@theme(?:\s+inline)?\s*\{([\s\S]*?)\n\}/g)) {
    for (const m of block[1].replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)) {
      // Fonts belong to the app (its own --font-sans); the bl-theme opts into the iOS stack.
      if (!SHADCN_COLORS.test(m[1]) && !/^font-/.test(m[1])) vars[m[1]] = m[2].trim();
    }
  }
  return vars;
}

const CODE_FONT_CSS = 'packages/ui/src/docstream/code-font.css';
const CODE_FONTS = 'packages/ui/src/docstream/fonts';
function baseItem() {
  const tokens = read('packages/ui/src/tokens.css');
  const customVariant = tokens.match(/@custom-variant\s+dark\s+([^;]+);/)?.[1];
  const styles = read('packages/ui/src/styles.css');
  const converted = cssToRegistry(styles);
  checkCssArrived(styles, converted);
  // Syntax highlighting: styles.css imports it, and imports don't travel, so its rules come along, with the font from this registry.
  const codeFont = read(CODE_FONT_CSS).replace('./fonts/', `${URL_BASE}/fonts/`);
  const codeRules = cssToRegistry(codeFont);
  const css = {
    ...(customVariant ? { [`@custom-variant dark ${customVariant}`]: {} } : {}),
    ...converted,
    ...codeRules,
  };
  return {
    name: 'bl-ui',
    type: 'registry:style',
    title: 'BL UI',
    description:
      "BL UI's tokens and framework CSS: registers its extra color utilities (text-tertiary-foreground, bg-bar, text-success, …), the radius, text-size, shadow and size scales and the spring motion tokens next to shadcn's, plus the keyframes and scrollbar rules the parts use. Every other item depends on it.",
    cssVars: { theme: themeVars() },
    css,
    docs: 'BL UI reads your shadcn theme variables (and --radius, --font-sans). For the iOS look add the bl-theme item. The "dark" variant is redefined to also match the element that carries .dark, so a ThemeScope root can restyle itself.',
    files: [],
  };
}

/* ── bl-theme: the iOS palette as a shadcn theme (opt-in) ── */
function parseRules(css) {
  const rules = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = {};
    for (const d of m[2].matchAll(/(--[\w-]+|color-scheme)\s*:\s*([^;]+);/g)) decls[d[1]] = d[2].trim();
    rules.push({ selector: m[1].trim().replace(/\s+/g, ' '), decls });
  }
  return rules;
}
// The iOS font stack (`--font-sans` / `--font-mono` in tokens.css), written to the app's @theme by the bl-theme only.
function fontVars() {
  const css = read('packages/ui/src/tokens.css');
  const vars = {};
  for (const m of css.matchAll(/^\s*--(font-(?:sans|mono)):\s*([^;]+);/gm)) vars[m[1]] = m[2].trim();
  return vars;
}
function themeItem() {
  const rules = parseRules(read('packages/ui/src/theme.css'));
  const strip = (decls) => Object.fromEntries(Object.entries(decls).filter(([k]) => k.startsWith('--')).map(([k, v]) => [k.slice(2), v]));
  const light = rules.find((r) => r.selector.startsWith(':root'));
  const dark = rules.find((r) => r.selector.startsWith('.dark'));
  const scopes = rules.filter((r) => r.selector.startsWith('[data-theme-scope'));
  return {
    name: 'bl-theme',
    type: 'registry:theme',
    title: 'BL theme',
    description:
      "BL UI's iOS look as a shadcn theme: sets your CSS variables (light and dark) to the iOS palette, plus the Workbench, terminal, sheet and glass theme scopes the Composer and floating chats use.",
    cssVars: { theme: fontVars(), light: strip(light.decls), dark: strip(dark.decls) },
    // A nested light subtree (BLProvider / ThemeScope put `light` on their root) needs the light values back; the CLI
    // only writes :root and .dark from cssVars.
    css: { '.light:not([data-theme-scope])': light.decls, ...Object.fromEntries(scopes.map((r) => [r.selector, r.decls])) },
    files: [],
  };
}

/* ── components: one item per group of library modules ── */
const graph = buildGraph({ errors });
const titleOf = (name) => name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const depsField = (npm) => npm.map(([n, v]) => (v ? `${n}@${v}` : n));

// The npm package must carry everything the docs show (a name documented on a page but missing from it would work
// with the registry and break with `npm install`): from the root barrel, or from the module's own entry point
// (`@brett_lamy/ui/<path>`, package-exports.mjs).
const barrelNames = new Set();
{
  const sf = ts.createSourceFile('index.ts', read(`${SRC}/index.ts`), ts.ScriptTarget.Latest, true);
  sf.forEachChild((n) => {
    if (ts.isExportDeclaration(n) && n.exportClause && ts.isNamedExports(n.exportClause)) for (const e of n.exportClause.elements) barrelNames.add(e.name.text);
  });
}
// The package root is the core and the foundation under it (ROOT_LIBRARIES): every other library is its own entry
// (`@brett_lamy/ui/audio`), so an app that imports the root never loads a library it doesn't use.
{
  const sf = ts.createSourceFile('index.ts', read(`${SRC}/index.ts`), ts.ScriptTarget.Latest, true);
  sf.forEachChild((n) => {
    if (!ts.isExportDeclaration(n) || !n.moduleSpecifier || !ts.isStringLiteral(n.moduleSpecifier)) return;
    const mod = resolveModule('index.ts', n.moduleSpecifier.text, graph.all);
    if (!mod) return;
    const lib = libraryOf(mod);
    if (!ROOT_LIBRARIES.has(lib.id)) errors.push(`${SRC}/index.ts re-exports ${n.moduleSpecifier.text}, which belongs to the ${lib.name} library: import it from ${lib.npm}`);
  });
}
const definedAnywhere = new Set();
const onSubpath = new Set();
const subpathModules = new Set(packageModules(graph));
for (const mod of graph.modules) {
  const ex = moduleExports(`${SRC}/${mod}`);
  for (const v of [...ex.values, ...ex.types]) {
    definedAnywhere.add(v);
    if (subpathModules.has(mod) || HAND_ENTRY[mod] || carriedBy(mod)) onSubpath.add(v);
  }
}
// shadcn's CLI goes by a file's last path part when it installs, so it turns `@/lib/x` into `@/components/ui/x` if
// both are being installed, and a part ends up importing from itself. So a lib file can't be named after a component.
for (const mod of graph.modules) {
  const name = mod.startsWith('lib/') && !mod.slice('lib/'.length).includes('/') ? mod.slice('lib/'.length).replace(/\.tsx?$/, '') : null;
  if (name && graph.modules.some((m) => m === `components/${name}.tsx` || m === `components/${name}.ts`)) errors.push(`${mod} has the same name as a component, which shadcn's CLI gets wrong: call it lib/${name}-model`);
}
const componentItems = [...graph.items.values()].map((it) => {
  const m = it.manifest ?? {};
  const type = it.kind === 'lib' ? 'registry:lib' : 'registry:ui';
  for (const e of m.exports ?? []) {
    if (!definedAnywhere.has(e)) errors.push(`registry/components/${it.name}.json: nothing in the library exports "${e}"`);
    else if (!barrelNames.has(e) && !onSubpath.has(e)) errors.push(`registry/components/${it.name}.json: "${e}" is documented but neither in packages/ui/src/index.ts nor on a package subpath`);
  }
  return {
    name: it.name,
    type,
    title: m.title ?? titleOf(it.name),
    description: m.description ?? `${titleOf(it.name)} — part of BL UI's library (${it.files.join(', ')}).`,
    dependencies: depsField(it.npm),
    registryDependencies: [BASE_ITEM, ...it.deps.map(itemUrl)],
    ...(m.css ? { css: m.css } : {}),
    // A manifest's `publicFiles` maps an asset (a service worker script) to where it must be served from: it installs as
    // a registry:file at that target (`~/public/…` is the project root's public folder), not next to the code.
    files: it.files.map((f) =>
      m.publicFiles?.[f]
        ? { path: `${SRC}/${f}`, type: 'registry:file', target: m.publicFiles[f] }
        : { path: `${SRC}/${f}`, type, target: f.startsWith('components/') ? `components/ui/${f.slice('components/'.length)}` : f },
    ),
    ...(m.page ? { meta: { page: m.page, exports: m.exports } } : {}),
  };
});

/* ── blocks ── */
const BLOCKS_DIR = 'registry/blocks';
// A relative import that stays inside the block's own folder. Resolved under a stand-in folder, because joining from
// the root would clamp `../other-block/file` back inside and let it through.
const isOwnFile = (from, spec) => spec.startsWith('.') && !posix.relative('/block', posix.join('/block', posix.dirname(from), spec)).startsWith('..');

const blockItems = readdirSync(join(ROOT, BLOCKS_DIR), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(ROOT, BLOCKS_DIR, d.name, 'meta.json')))
  .map((d) => d.name)
  .sort()
  .map((slug) => {
    const meta = readJson(`${BLOCKS_DIR}/${slug}/meta.json`);
    if (meta.name !== slug) errors.push(`${BLOCKS_DIR}/${slug}/meta.json: name must be "${slug}"`);
    const deps = new Set();
    // Other blocks this one opens (a desktop launching the example apps): installed first, by URL, like library items.
    const blockDeps = new Set();
    const files = meta.files.map((f) => {
      const path = `${BLOCKS_DIR}/${slug}/${f}`;
      const isCode = /\.tsx?$/.test(f);
      if (!existsSync(join(ROOT, path))) errors.push(`${path} is listed in meta.json but missing`);
      else if (isCode) {
        for (const spec of importsOf(path)) {
          const target = spec.startsWith('@/') ? resolveModule('', spec, graph.all) : null;
          // A sibling block's entry, by relative path (../<slug>/page): the same from the repo and once installed.
          const other = spec.startsWith('.') ? /^registry\/blocks\/([^/]+)\/page$/.exec(posix.normalize(posix.join(posix.dirname(path), spec)))?.[1] : undefined;
          if (target) deps.add(graph.owner.get(target));
          else if (other) {
            if (other === slug) errors.push(`${path}: a block cannot import itself`);
            else if (!existsSync(join(ROOT, BLOCKS_DIR, other, 'meta.json'))) errors.push(`${path}: "${spec}" is not a block`);
            else blockDeps.add(other);
          }
          else if (spec.startsWith('@/components/ui/') || spec.startsWith('@/lib/')) errors.push(`${path}: "${spec}" is not a library module`);
          else if (spec.startsWith('@/')) errors.push(`${path}: "${spec}" — blocks import library parts by @/components/ui/… or @/lib/…, and other blocks' entries by ../<slug>/page`);
          // Docstream and UI SDK are part of the library but not copied: a block imports them by the package's name, `@brett_lamy/ui` in its meta.json.
          else if (isUpstreamSdkSpecifier(spec)) errors.push(`${path}: "${spec}" — the package ships UI SDK: import ${sdkSpecifier(spec)}`);
          else if ((spec === '@brett_lamy/ui' || spec.startsWith('@brett_lamy/ui/')) && !isPackageSpecifier(spec)) errors.push(`${path}: "${spec}" — blocks import the library's parts by @/components/ui/… or @/lib/…; only its docstream and UI SDK entries (@brett_lamy/ui/docstream…, @brett_lamy/ui/sdk/…) by name`);
          else if (!(spec === 'react' || spec.startsWith('react/') || isOwnFile(f, spec) || (meta.dependencies || []).some((d) => spec === d || spec.startsWith(d + '/')))) {
            errors.push(`${path}: imports "${spec}" — blocks may import only react, @/components/ui/…, @/lib/…, their own files, other blocks' entries (../<slug>/page) and meta.dependencies`);
          }
        }
      }
      return { path, type: isCode ? 'registry:component' : 'registry:file', target: `components/blocks/${slug}/${f}` };
    });
    return {
      name: slug,
      type: 'registry:block',
      title: meta.title,
      description: meta.description,
      categories: meta.categories,
      dependencies: (meta.dependencies || []).map((n) => (npmVersion(n) ? `${n}@${npmVersion(n)}` : n)),
      registryDependencies: [BASE_ITEM, ...[...deps].sort().map(itemUrl), ...[...blockDeps].sort().map(itemUrl)],
      files,
      meta: { entry: `components/blocks/${slug}/page.tsx` },
    };
  });

/* ── libraries: a whole library in one `shadcn add` ── */
// An item with no files of its own: the registry items of every module the library owns (the core: every module no
// other library lists). Docstream, its editor and UI SDK ship in the npm package, which the items that use them install.
const itemsOf = (mods) => [...new Set(mods.map((mod) => graph.owner.get(mod)).filter(Boolean))].sort();
const libraryItem = (lib, mods) => ({
  name: `library-${lib.entry ?? lib.id}`,
  type: 'registry:item',
  title: `${lib.name} (library)`,
  description: `Every part of the ${lib.name} library (${lib.npm} on npm): ${lib.tagline}`,
  registryDependencies: [BASE_ITEM, ...itemsOf(mods).map(itemUrl)],
});
// Every library that owns modules the registry copies gets one: the core, the libraries with a generated entry, and
// OpenCode, whose entry is written by hand. Every module the library owns is in it, the ones without an npm entry of
// their own among them: a copy needs them all.
const libraryItems = LIBRARIES.map((lib) => [lib, graph.modules.filter((mod) => libraryOf(mod).id === lib.id)])
  .filter(([, mods]) => mods.length)
  .map(([lib, mods]) => libraryItem(lib, mods));
{
  const taken = new Set([...componentItems, ...blockItems].map((it) => it.name));
  for (const it of libraryItems) if (taken.has(it.name)) errors.push(`the library item "${it.name}" has the name of a component or a block`);
  for (const lib of ENTRY_LIBRARIES) if (!libraryModules(graph, lib).length) errors.push(`the library "${lib.id}" has no module with an entry`);
}

const registry = {
  $schema: 'https://ui.shadcn.com/schema/registry.json',
  name: 'bl-ui',
  homepage: URL_BASE.replace(/\/r$/, ''),
  items: [baseItem(), themeItem(), ...componentItems, ...blockItems, ...libraryItems],
};
const registryJson = JSON.stringify(registry, null, 2) + '\n';

// One import path per name (one-path.mjs): `--check` fails on a name two entries export; a plain run says so and
// still writes, so the entries can be brought up to date while it is being fixed.
const packageJson = withPackageExports(readJson('packages/ui/package.json'), graph);
{
  const paths = onePathErrors(packageJson.exports);
  if (CHECK) errors.push(...paths);
  else for (const p of paths) console.warn('! ' + p);
}

if (errors.length) {
  console.error(errors.map((e) => '✗ ' + e).join('\n'));
  process.exit(1);
}

let registryFile = 'registry.json';
// The package's per-module entry points (package-exports.mjs), from the same graph.
emit('packages/ui/package.json', JSON.stringify(packageJson, null, 2) + '\n');
// …and the modules behind the generated entries: one per library, one per UI SDK entry.
emitFolder(`${SRC}/libraries`, libraryEntries(graph).map(([file, content]) => [file.slice('libraries/'.length), content]));
emitFolder(`${SRC}/sdk`, sdkShims().map(([file, content]) => [file.slice('sdk/'.length), content]));
if (URL_BASE === PROD_URL) emit('registry.json', registryJson);
else {
  // Another host: build from a temporary registry.json, leaving the committed one alone.
  registryFile = join(mkdtempSync(join(tmpdir(), 'bl-registry-')), 'registry.json');
  writeFileSync(registryFile, registryJson);
}
if (errors.length) {
  console.error(errors.map((e) => '✗ ' + e).join('\n'));
  process.exit(1);
}
console.log(
  `registry: ${registry.items.length} items (${componentItems.length} components, ${blockItems.length} blocks, ${libraryItems.length} libraries)` +
    (written.length ? `; wrote ${written.join(', ')}` : '; up to date'),
);

if (flag('--static') && !CHECK) {
  // shadcn resolves each item's file paths from the cwd, so run it at the repo root.
  const bin = join(ROOT, 'node_modules/.bin/shadcn');
  execFileSync(existsSync(bin) ? bin : 'npx', [...(existsSync(bin) ? [] : ['shadcn@latest']), 'build', registryFile, '-o', OUT], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  // The code font bl-ui's CSS links, and its licenses.
  cpSync(join(ROOT, CODE_FONTS), join(OUT, 'fonts'), { recursive: true });
  // A copied file names UI SDK as the package ships it: `@ui-sdk/react/dialog` → `@brett_lamy/ui/sdk/react/dialog`.
  const upstream = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(@ui-sdk\/(?:core|react)(?:\/[^"']*)?)\2/g;
  let rewritten = 0;
  for (const file of readdirSync(OUT).filter((f) => f.endsWith('.json'))) {
    const item = JSON.parse(readFileSync(join(OUT, file), 'utf8'));
    let changed = false;
    for (const f of item.files ?? []) {
      if (typeof f.content !== 'string') continue;
      const next = f.content.replace(upstream, (_, head, quote, spec) => `${head}${quote}${sdkSpecifier(spec)}${quote}`);
      if (next !== f.content) { f.content = next; changed = true; }
      if (/["']@ui-sdk\/(core|react)/.test(f.content)) throw new Error(`${file}: ${f.path} still names @ui-sdk after the rewrite`);
    }
    if (changed) { writeFileSync(join(OUT, file), JSON.stringify(item, null, 2) + '\n'); rewritten++; }
  }
  console.log(`static registry → ${OUT.startsWith(ROOT) ? rel(OUT) : OUT} (${rewritten} items name UI SDK as @brett_lamy/ui/sdk/…, from @brett_lamy/ui@${uiVersion()})`);
}

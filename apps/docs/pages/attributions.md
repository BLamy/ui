# Attributions

BL UI is built on other people's open-source work. This page lists the third-party libraries the components, blocks and docs use, what each one does here, and its license. Versions are the ones this release pins. Each project's own license text ships with its npm package, and the links go to the projects.

{% hint style="info" %}
Most of these are MIT, ISC, BSD or Apache-2.0. Three need a closer look before you ship them in a closed-source app. **Strudel** (`@strudel/web`, used by docstream's Strudel player and the Strudel Studio and Apple Music blocks) is **AGPL-3.0-or-later**: it is a dependency of `@brett_lamy/ui`, so it installs with the package, but it runs in the page only once a pattern plays (docstream's own words: "Strudel runs in the page (`@strudel/web`, AGPL-3.0, loaded on the first play)"). **FFmpeg** (the video tools' WebAssembly build) is **LGPL-2.1+**. **ELK** (`elkjs`, which lays out diagrams, and is only installed if you ask for that) is **EPL-2.0 OR GPL-3.0-or-later**.
{% endhint %}

## Foundations

| Library | Used for | License |
| --- | --- | --- |
| [React](https://react.dev) and React DOM 19 | Everything | MIT |
| [UI SDK](https://ui-sdk.dev) (`@ui-sdk/core`, `@ui-sdk/react`) by Vercel, through our fork [BLamy/ui-sdk](https://github.com/BLamy/ui-sdk), a build of which ships inside `@brett_lamy/ui` (`@brett_lamy/ui/sdk/…`) | Behavior for every component: buttons, menus, dialogs, popovers, lists, pickers, trees, tabs, toasts, focus and keyboard handling, selection, drag and drop, dates, colors, ARIA; and the behaviors the containers are built from. The fork adds layer hosts, a `when` option on `bindLayer` and two exported kernel types (see [Built on UI SDK](https://blamy.github.io/ui/#/ui-sdk)). Copyright 2026 Vercel, Inc.; the fork's changed files say so at the top. | Apache-2.0 |
| [Tailwind CSS](https://tailwindcss.com) 4 | Styling, through the design tokens | MIT |
| [shadcn/ui](https://ui.shadcn.com) | The registry format and the `shadcn` CLI that copies components into your project | MIT |
| [class-variance-authority](https://cva.style) | Variant recipes | Apache-2.0 |
| [clsx](https://github.com/lukeed/clsx) and [tailwind-merge](https://github.com/dcastil/tailwind-merge) | Class names (`cn`) | MIT |
| [Motion](https://motion.dev) (`framer-motion`) | Springs, layout and gesture animation | MIT |
| [Geist Mono Highlight](https://geist-mono-highlight.vercel.app/) by Shu Ding, on Vercel's [Geist Mono](https://vercel.com/font) | The color font that highlights code. It ships in the package with both licenses beside it (`dist/docstream/fonts`) | OFL-1.1 (the font), MIT (the gpu-lexer model in it) |
| [Codicons](https://github.com/microsoft/vscode-codicons) (`@vscode/codicons`) | Debugger control icons in `DebugToolbar` | CC-BY-4.0 (the icons, as the package declares), MIT (its code) |

UI SDK is licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). Our fork keeps that license and its copyright notice: the build inside `@brett_lamy/ui` (`dist/vendor/ui-sdk`) ships UI SDK's `LICENSE` and a `NOTICE.md` that says where it came from and what the fork changes, every file the fork changes from upstream says so at its top, and the package's license field is `MIT AND Apache-2.0 AND OFL-1.1` (the last for the code font). A registry install copies BL UI's own source, not UI SDK's; UI SDK reaches your app, with its license, inside `@brett_lamy/ui`.

## Trees, files and data

| Library | Used for | License |
| --- | --- | --- |
| [Trees](https://trees.software) (`@pierre/trees`) by The Pierre Computer Co. | The file tree in the T3 block's workbench | Apache-2.0 |
| [Diffs](https://www.npmjs.com/package/@pierre/diffs) (`@pierre/diffs`) by The Pierre Computer Co. | The code diff in the T3 block's workbench | Apache-2.0 |
| [visual-json](https://github.com/vercel-labs/visual-json) (`@visual-json/react`, `@visual-json/yaml`, `@visual-json/core`) by Vercel Labs | JSON and YAML files in the Notes block | Apache-2.0 |
| [use-fs](https://github.com/TimMikeladze/use-fs) | Folders from your computer and the browser's private file system (OPFS) in the Notes and Reminders blocks | MIT |
| [PGlite](https://pglite.dev) (`@electric-sql/pglite`, `@electric-sql/pglite-tools`) by ElectricSQL | Postgres in the browser for the SQL console, schema tree and storage components | Apache-2.0 |

## Documents and editing

| Library | Used for | License |
| --- | --- | --- |
| Docstream and Docstream Editor (`@brett_lamy/ui/docstream`, `@brett_lamy/ui/docstream-editor`) | MarkdownView, MarkdownEditor and the docs site itself. Part of BL UI since 6.0 (before, the packages `@brett_lamy/docstream` and `@brett_lamy/docstream-editor`, from [BLamy/docstream](https://github.com/BLamy/docstream) and [BLamy/docstream-editor](https://github.com/BLamy/docstream-editor)); they bring the libraries below. | — |
| [Pele](https://pele.run) by Obsidian | Mermaid diagrams, drawn as SVG | MIT |
| [XState](https://stately.ai/docs/xstate) by Stately, an optional peer | Running, simulating and editing state machines in StateDiagram, a CloudflareDiagram service's machine, and docstream's ` ```xstate ` fence (each loads it when it's shown; docstream 2.0.1 had it as a dependency) | MIT |
| [Babel's parser](https://babeljs.io/docs/babel-parser) (`@babel/parser`) | Reading a machine's source text (`createMachine({…})`, `setup(…)`) without running it: `parseXState` (`@brett_lamy/ui/lib/state-diagram-source`), behind StateDiagram's `source` and the xstate fence; loaded with them | MIT |
| [ELK](https://eclipse.dev/elk/) (`elkjs`) by the Eclipse Foundation, an optional peer | Laying out Diagram, StateDiagram and an unplaced CloudflareDiagram system, in a worker, when a layout's first asked for. An app with fixed positions never loads it | **EPL-2.0 OR GPL-3.0-or-later** |
| [KaTeX](https://katex.org) | Math blocks, with KaTeX's own fonts (loaded with the first math block) | MIT |
| [Tiptap](https://tiptap.dev) and [ProseMirror](https://prosemirror.net) | The rich-text editors | MIT |
| [highlight.js](https://highlightjs.org) and [lowlight](https://github.com/wooorm/lowlight) | Code-block highlighting in the docs site's editor setup | BSD-3-Clause, MIT |
| [yaml](https://eemeli.org/yaml/) | Front matter and YAML parsing | ISC |
| [Acorn](https://github.com/acornjs/acorn) | Parsing Strudel code for its syntax tree | MIT |
| [rrweb](https://github.com/rrweb-io/rrweb) | Replaying recorded sessions in ReplayPreview | MIT |
| [tscircuit](https://tscircuit.com) ([RunFrame](https://github.com/tscircuit/runframe), `@tscircuit/eval`) | Docstream's ` ```tscircuit ` fence: the circuit runs in tscircuit's hosted RunFrame (`runframe.vercel.app`, cross-origin) and its compiler loads from jsDelivr in a worker, at a pinned version. Nothing of it ships in the package, and the fence needs the network | Not shipped (see each project) |
| [VizEngine](https://www.npmjs.com/package/@brett_lamy/viz-engine) (`@brett_lamy/viz-engine`), an optional peer | `VizEmbed` scenes in a document (`@brett_lamy/ui/docstream/viz`) | The author's own package |

## GPU libraries

| Library | Used for | License |
| --- | --- | --- |
| [gpu-lexer](https://github.com/shuding/gpu-lexer) by Shu Ding | Syntax highlighting on the GPU, for CodeEditor's token engines | MIT |
| [gpu-time](https://www.npmjs.com/package/gpu-time) by Arik Chakma | Natural-language times in NaturalTimeInput | MIT |
| [gpu-cron](https://github.com/jlsajfj/gpu-cron) | Natural language to cron in CronEditor | MIT |
| [gpu-query](https://github.com/safzanpirani/gpu-query) by Safzan Pirani | Natural-language filters. It isn't on npm, so its runtime is vendored with its license in `lib/gpu-query`. | MIT |

## Audio, video and 3D

| Library | Used for | License |
| --- | --- | --- |
| [Strudel](https://strudel.cc) (`@strudel/web`) | Live-coded music in docstream's Strudel player (StrudelPlayer, the ` ```strudel ` fence) and the Strudel Studio and Apple Music blocks; loaded on the first play | **AGPL-3.0-or-later** |
| [Tidal's dirt-samples](https://github.com/tidalcycles/Dirt-Samples) | The sample banks the Strudel player loads by default (`github:tidalcycles/dirt-samples`), fetched on the first play, so `s("bd sd")` sounds as it does on strudel.cc. Not shipped; pass your own `samples` to use others | See the repository |
| [FFmpeg](https://ffmpeg.org), with [libvpx](https://chromium.googlesource.com/webm/libvpx) and [LAME](https://lame.sourceforge.io), built with the [openclaw/ffmpeg-wasm](https://github.com/openclaw/ffmpeg-wasm) scripts | The WebAssembly video tools. It is built from source without `--enable-gpl` or `--enable-nonfree`, and each license file is copied next to the build. | **LGPL-2.1+** (FFmpeg, LAME), BSD (libvpx), MIT (build scripts) |

The STL viewer is Docstream's own WebGL code and has no third-party dependencies.

## Other runtime libraries

| Library | Used for | License |
| --- | --- | --- |
| [cronstrue](https://github.com/bradymholt/cronstrue) | Describing cron expressions in words | MIT |
| [wterm](https://github.com/vercel-labs/wterm) (`@wterm/dom`, `@wterm/react`, `@wterm/ghostty`) by Vercel Labs | The terminal emulator inside `Terminal` | Apache-2.0 |
| [isomorphic-git](https://isomorphic-git.org) and [buffer](https://github.com/feross/buffer) | Reading git worktrees in the browser, in the Worktree Atlas block | MIT |
| [perfect-freehand](https://github.com/steveruizok/perfect-freehand) by Steve Ruiz | Pressure-sensitive strokes in the PencilKit sketch pad | MIT |
| [agent-wasm](https://github.com/BLamy/agent-wasm) (`@agent-wasm/core`, `@agent-wasm/tailscale-connect`) | The in-browser Node sandbox behind live React demos (Docstream's playground), and the optional Tailscale connection in the Safari block | MIT, BSD-3-Clause |
| [Google Fonts](https://fonts.google.com) | The font picker's catalog. Fonts load from Google's servers under each font's own license, mostly the SIL Open Font License. | Per font |
| [jsonc-parser](https://github.com/microsoft/node-jsonc-parser) by Microsoft | Reading `wrangler.jsonc` with its comments, so writing to it changes only what changed. Only `@brett_lamy/ui/cloudflare` reaches it | MIT |

## Data

The Cloudflare catalog, in `@brett_lamy/ui/cloudflare`, is generated from these by `tools/cloudflare/catalog.mjs`, each pinned to an exact version. It's about 150 KB, or 26 KB gzipped, and only an app that imports that entry gets it.

| Source | Used for | License |
| --- | --- | --- |
| [Cloudflare's docs](https://github.com/cloudflare/cloudflare-docs) (`cloudflare/cloudflare-docs` at `5c2ac2bf064c`), © Cloudflare, Inc. and contributors | Product names, URLs, groups and descriptions, copied unchanged, and event names. Each product's class and parent are added here | [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Wrangler](https://github.com/cloudflare/workers-sdk) 4.157.0's `config-schema.json` and type generator | Binding keys, their fields, and which runtime type each has | MIT OR Apache-2.0 |
| [`@cloudflare/workers-types`](https://github.com/cloudflare/workerd) 5.20261104.1 | Each runtime type's methods, and the handlers a Worker can export | MIT OR Apache-2.0 |

Cloudflare's names are used in words, to say which of their products a thing is. Cloudflare is a trademark of Cloudflare, Inc., which doesn't endorse this library, and none of its logos are in it.

## Design references

The icon set is drawn for BL UI, and since 6.0 it is the only one: docstream and its editor draw with it too (2.0.1's Lucide icons are gone). Its names follow the SF Symbols vocabulary, and several components and blocks follow Apple's Human Interface Guidelines and apps (Notes, Reminders, Music, Mail, Settings). No Apple artwork or fonts are included. The system font stack only names fonts that are already on the device; the only font files in the package are KaTeX's, and the font picker loads Google Fonts from Google.

StateDiagram and CloudflareDiagram draw the way [XState's visualizer](https://stately.ai/docs/visualizer) by Stately does (cards with sections of chips, labels on the routes). That is a design reference only: none of the visualizer's code or artwork is in the library (XState itself is the optional peer above).

## Building and testing

These run during development and CI. They don't ship in the package.

| Tool | License |
| --- | --- |
| [Vite](https://vite.dev), [Vitest](https://vitest.dev), [esbuild](https://esbuild.github.io) | MIT |
| [Nx](https://nx.dev) | MIT |
| [TypeScript](https://www.typescriptlang.org) | Apache-2.0 |
| [Playwright](https://playwright.dev) | Apache-2.0 |
| [axe-core](https://github.com/dequelabs/axe-core) by Deque, for the accessibility audit | MPL-2.0 |
| [Storybook](https://storybook.js.org) | MIT |
| [ESLint](https://eslint.org), [typescript-eslint](https://typescript-eslint.io), [Prettier](https://prettier.io), [Knip](https://knip.dev) | MIT, ISC (Knip) |
| [SWC](https://swc.rs) | Apache-2.0 |
| [jsdom](https://github.com/jsdom/jsdom), [jsQR](https://github.com/cozmo/jsQR) | MIT, Apache-2.0 |

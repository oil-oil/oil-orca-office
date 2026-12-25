// Put the online demo together in .orca/pages, from the plugin's own files plus
// the small host in pages/. Nothing is copied inside the repository, and nothing
// needs installing: GitHub runs this very script.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url)),
  out = process.argv[2] ?? root + '.orca/pages',
  site = 'https://oil-oil.github.io/oil-orca-office/'
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const path of [
  'LICENSE',
  'src',
  'pages',
  'assets/models',
  'assets/portraits',
  'assets/treats',
  'assets/vendor',
  'assets/store/icon.webp',
  'assets/store/cover.webp',
])
  cpSync(root + path, out + '/' + path, {
    recursive: true,
    filter: (from) => !/\.ts$|src\/(index\.html|empty\.txt)$/.test(from),
  })

/** Fail loudly if the panel's page no longer has the place we build on. */
function insert(html, mark, text) {
  if (html.split(mark).length !== 2) throw Error('src/index.html changed around ' + mark)
  return html.replace(mark, () => text)
}
const title = 'Oil Office · Live 3D demo',
  about = 'A live 3D office for your Orca bots and agents. Look around, switch themes, send coffee.'
let html = readFileSync(root + 'src/index.html', 'utf8')
// The page sits at the top of the site, and every path in it still starts from src/.
html = insert(
  html,
  '<meta charset="utf-8" />',
  `<meta charset="utf-8" />
    <base href="./src/" />`,
)
html = insert(
  html,
  '<title>Oil Office</title>',
  `<title>${title}</title>
    <meta name="description" content="${about}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${about}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${site}" />
    <meta property="og:image" content="${site}assets/store/cover.webp" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="canonical" href="${site}" />
    <link rel="icon" type="image/webp" href="../assets/store/icon.webp" />`,
)
html = insert(
  html,
  '<link rel="stylesheet" href="./office.css" />',
  `<link rel="stylesheet" href="./office.css" />
    <link rel="stylesheet" href="../pages/demo.css" />`,
)
html = insert(
  html,
  '<script type="module" src="./panel.mjs"></script>',
  `<a id="repo" target="_blank" rel="noopener">
      <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path
          d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
        />
      </svg>
      <span>GitHub</span>
    </a>
    <div id="hint" class="pop" role="status" data-open="false" inert>
      <span id="hint-text"></span>
      <a id="hint-go" target="_blank" rel="noopener"></a>
      <button id="hint-close">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M6 6l12 12M6 18 18 6" />
        </svg>
      </button>
    </div>
    <script type="module" src="../pages/host.mjs"></script>
    <script type="module" src="./panel.mjs"></script>`,
)
writeFileSync(out + '/index.html', html)
console.log('Built', out)

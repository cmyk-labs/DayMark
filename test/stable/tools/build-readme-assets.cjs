// Generate README artwork from the same brand copy and icon as the app.
const fs = require('node:fs');
const path = require('node:path');
const P = require('./paths.cjs');

const outDir = path.join(P.projectRoot, 'assets', 'readme');
const dictionary = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/i18n/shell.json'), 'utf8'));
const logo = fs.readFileSync(path.join(P.projectRoot, 'assets/logo.svg'), 'utf8')
  .replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  .replace(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1>/g, '');
const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif";
fs.mkdirSync(outDir, { recursive: true });

// The tagline remains selectable Markdown text; the wordmark follows the page theme.
function wordmark(dark) {
  const name = escape(dictionary['zh-CN']['shell.appName']);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="288" height="88" viewBox="0 0 288 88" role="img" aria-labelledby="title">
  <title id="title">${name}</title>
  <svg x="8" y="12" width="64" height="64" viewBox="0 0 32 32" aria-hidden="true">${logo}</svg>
  <g font-family="${font}">
    <text x="88" y="44" dominant-baseline="central" font-size="40" font-weight="650" fill="${dark ? '#e6edf3' : '#1f2937'}">${name}</text>
  </g>
</svg>
`;
}

for (const dark of [false, true]) {
  fs.writeFileSync(path.join(outDir, dark ? 'hero-dark.svg' : 'hero.svg'), wordmark(dark), 'utf8');
}
console.log('Generated light and dark README wordmarks using the app name and icon.');

// GitHub Octicons, MIT; geometry from revision 3373ca66d742139a82ba6cac8e25bde287b79c15.
// See licenses/Octicons-MIT.txt. Each navigation link is one image so its icon and label wrap together.
const navigationIcons = {
  "language": "<path d=\"M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM5.78 8.75a9.64 9.64 0 0 0 1.363 4.177c.255.426.542.832.857 1.215.245-.296.551-.705.857-1.215A9.64 9.64 0 0 0 10.22 8.75Zm4.44-1.5a9.64 9.64 0 0 0-1.363-4.177c-.307-.51-.612-.919-.857-1.215a9.927 9.927 0 0 0-.857 1.215A9.64 9.64 0 0 0 5.78 7.25Zm-5.944 1.5H1.543a6.507 6.507 0 0 0 4.666 5.5c-.123-.181-.24-.365-.352-.552-.715-1.192-1.437-2.874-1.581-4.948Zm-2.733-1.5h2.733c.144-2.074.866-3.756 1.58-4.948.12-.197.237-.381.353-.552a6.507 6.507 0 0 0-4.666 5.5Zm10.181 1.5c-.144 2.074-.866 3.756-1.58 4.948-.12.197-.237.381-.353.552a6.507 6.507 0 0 0 4.666-5.5Zm2.733-1.5a6.507 6.507 0 0 0-4.666-5.5c.123.181.24.365.353.552.714 1.192 1.436 2.874 1.58 4.948Z\"/>",
  "demo": "<path d=\"M8 2c1.981 0 3.671.992 4.933 2.078 1.27 1.091 2.187 2.345 2.637 3.023a1.62 1.62 0 0 1 0 1.798c-.45.678-1.367 1.932-2.637 3.023C11.67 13.008 9.981 14 8 14c-1.981 0-3.671-.992-4.933-2.078C1.797 10.83.88 9.576.43 8.898a1.62 1.62 0 0 1 0-1.798c.45-.677 1.367-1.931 2.637-3.022C4.33 2.992 6.019 2 8 2ZM1.679 7.932a.12.12 0 0 0 0 .136c.411.622 1.241 1.75 2.366 2.717C5.176 11.758 6.527 12.5 8 12.5c1.473 0 2.825-.742 3.955-1.715 1.124-.967 1.954-2.096 2.366-2.717a.12.12 0 0 0 0-.136c-.412-.621-1.242-1.75-2.366-2.717C10.824 4.242 9.473 3.5 8 3.5c-1.473 0-2.825.742-3.955 1.715-1.124.967-1.954 2.096-2.366 2.717ZM8 10a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 10Z\"/>",
  "download": "<path d=\"M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z\"/><path d=\"M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.969a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.78a.749.749 0 1 1 1.06-1.06l1.97 1.969Z\"/>",
  "guide": "<path d=\"M0 1.75A.75.75 0 0 1 .75 1h4.253c1.227 0 2.317.59 3 1.501A3.743 3.743 0 0 1 11.006 1h4.245a.75.75 0 0 1 .75.75v10.5a.75.75 0 0 1-.75.75h-4.507a2.25 2.25 0 0 0-1.591.659l-.622.621a.75.75 0 0 1-1.06 0l-.622-.621A2.25 2.25 0 0 0 5.258 13H.75a.75.75 0 0 1-.75-.75Zm7.251 10.324.004-5.073-.002-2.253A2.25 2.25 0 0 0 5.003 2.5H1.5v9h3.757a3.75 3.75 0 0 1 1.994.574ZM8.755 4.75l-.004 7.322a3.752 3.752 0 0 1 1.992-.572H14.5v-9h-3.495a2.25 2.25 0 0 0-2.25 2.25Z\"/>",
  "releases": "<path d=\"M1 7.775V2.75C1 1.784 1.784 1 2.75 1h5.025c.464 0 .91.184 1.238.513l6.25 6.25a1.75 1.75 0 0 1 0 2.474l-5.026 5.026a1.75 1.75 0 0 1-2.474 0l-6.25-6.25A1.752 1.752 0 0 1 1 7.775Zm1.5 0c0 .066.026.13.073.177l6.25 6.25a.25.25 0 0 0 .354 0l5.025-5.025a.25.25 0 0 0 0-.354l-6.25-6.25a.25.25 0 0 0-.177-.073H2.75a.25.25 0 0 0-.25.25ZM6 5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z\"/>"
};
const navigationLabels = {
  'zh-CN': { demo: ['在线体验', 90], download: ['下载使用', 90], guide: ['快速开始', 90], releases: ['版本更新', 90] },
  en: { demo: ['Try the demo', 120], download: ['Download', 100], guide: ['Get started', 108], releases: ['Release notes', 130] }
};
for (const dark of [false, true]) {
  const suffix = dark ? '-dark' : '';
  const ink = dark ? '#9da7b3' : '#656d76';
  const link = dark ? '#4493f8' : '#0969da';
  fs.writeFileSync(path.join(outDir, 'nav-language' + suffix + '.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="' + ink + '">' + navigationIcons.language + '</svg>\n');
  for (const [lang, entries] of Object.entries(navigationLabels)) {
    for (const [name, [label, width]] of Object.entries(entries)) {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="24" viewBox="0 0 ' + width + ' 24"><g transform="translate(0 4)" fill="' + ink + '">' + navigationIcons[name] + '</g><text x="22" y="17.5" fill="' + link + '" font-family="Arial, Microsoft YaHei, sans-serif" font-size="16">' + escape(label) + '</text></svg>\n';
      fs.writeFileSync(path.join(outDir, 'nav-' + name + '-' + lang + suffix + '.svg'), svg);
    }
  }
}

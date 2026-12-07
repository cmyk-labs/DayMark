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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="72" viewBox="0 0 256 72" role="img" aria-labelledby="title">
  <title id="title">${name}</title>
  <svg x="15" y="12" width="48" height="48" viewBox="0 0 32 32" aria-hidden="true">${logo}</svg>
  <g font-family="${font}">
    <text x="79" y="47" font-size="38" font-weight="650" fill="${dark ? '#e6edf3' : '#1f2937'}">${name}</text>
  </g>
</svg>
`;
}

for (const dark of [false, true]) {
  fs.writeFileSync(path.join(outDir, dark ? 'hero-dark.svg' : 'hero.svg'), wordmark(dark), 'utf8');
}
console.log('Generated light and dark README wordmarks using the app name and icon.');

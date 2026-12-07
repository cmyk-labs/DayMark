// Resolve Playwright via standard Node module resolution or an explicit override.
const path = require('node:path');
let library;
try {
  library = process.env.WORKLOG_PLAYWRIGHT_PATH
    ? require(path.resolve(process.env.WORKLOG_PLAYWRIGHT_PATH))
    : require('playwright');
} catch {
  throw Error('未找到 Playwright；请运行 npm install（建议设置 PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1）或通过 WORKLOG_PLAYWRIGHT_PATH 指定路径。');
}
module.exports = library;

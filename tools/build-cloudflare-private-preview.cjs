const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const tempRoot = path.resolve(os.tmpdir());
const output = path.resolve(
  process.argv[2] || path.join(tempRoot, `playone-private-preview-${Date.now()}`)
);
const relativeToTemp = path.relative(tempRoot, output);

if (!relativeToTemp || relativeToTemp.startsWith('..') || path.isAbsolute(relativeToTemp)) {
  throw new Error(`Preview output must be a new folder inside the OS temp directory: ${output}`);
}
if (fs.existsSync(output)) {
  throw new Error(`Refusing to overwrite existing preview output: ${output}`);
}

// 12-05：先跑正式站的建置（同樣的檔案清單、_headers、排除沒用到的大檔），再複製一份拿掉維修遮罩，兩邊不會再不一樣
const { execFileSync } = require('node:child_process');
execFileSync(process.execPath, [path.join(__dirname, 'build-cloudflare-pages.cjs')], { stdio: 'inherit' });
fs.cpSync(path.join(root, 'dist-cloudflare'), output, { recursive: true, errorOnExist: true, force: false });

const indexPath = path.join(output, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
const maintenanceGate = /<dialog id="maintenance-screen"[\s\S]*?<\/dialog>\s*<script>\s*\(\(\) => \{\s*const notice = document\.getElementById\('maintenance-screen'\);[\s\S]*?notice\.showModal\(\);\s*\}\)\(\);\s*<\/script>/g;
const matches = html.match(maintenanceGate) || [];
if (matches.length !== 1) {
  throw new Error(`Expected one maintenance gate in index.html; found ${matches.length}`);
}
html = html.replace(maintenanceGate, '');
fs.writeFileSync(indexPath, html);
fs.copyFileSync(path.join(__dirname, 'touch-test.html'), path.join(output, 'touch-test.html'));   // 12-29 iPhone 搖桿測試小頁，只有測試站有


console.log(`Private preview output ready: ${output}`);

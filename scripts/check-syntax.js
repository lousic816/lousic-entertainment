const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
  .map(match => match[1])
  .filter(src => !/^(https?:)?\/\//i.test(src));

const files = [...new Set([...scripts, 'seo-detail.js'])].filter(src => !src.startsWith('data:'));
const missing = [];
const invalid = [];

for (const src of files) {
  const filePath = path.resolve(root, src.split('?')[0]);
  if (!filePath.startsWith(root + path.sep) || !fs.existsSync(filePath)) {
    missing.push(src);
    continue;
  }
  try {
    new Function(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    invalid.push({ file: src, error: error.message });
  }
}

if (missing.length || invalid.length) {
  console.error('Missing local scripts:', missing);
  console.error('JavaScript syntax errors:', invalid);
  process.exit(1);
}

console.log(`Syntax check passed for ${files.length} local scripts referenced by index.html.`);

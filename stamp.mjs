// Run before publishing: `npm run stamp`. Gives every file the page loads a new version number,
// so that a browser never mixes saved old files with new ones.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const version = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const files = ['index.html', ...readdirSync('src').map((f) => `src/${f}`)];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  writeFileSync(file, text.replace(/(["'])((?:\.\/|src\/|styles\/)[\w-]+\.(?:js|css))(?:\?v=\d+)?\1/g, `$1$2?v=${version}$1`));
}
console.log(`version ${version}`);

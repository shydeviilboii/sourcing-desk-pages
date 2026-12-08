import { mkdir, readFile, writeFile } from 'node:fs/promises';

const project = new URL('../', import.meta.url);
const assets = {};
for (const [url, name, mime] of [
  ['/', 'index.html', 'text/html'],
  ['/style.css', 'style.css', 'text/css'],
  ['/app.js', 'app.js', 'text/javascript'],
  ['/product-translation-worker.js', 'product-translation-worker.js', 'text/javascript'],
]) {
  assets[url] = { mime, body: await readFile(new URL('docs/' + name, project), 'utf8') };
}
await mkdir(new URL('dist/server/', project), { recursive: true });
await writeFile(new URL('dist/server/index.js', project),
  'const assets = ' + JSON.stringify(assets) + ';\n'
  + 'const hanjaReadings = ' + await readFile(new URL('data/hanja-readings.json', project), 'utf8') + ';\n'
  + await readFile(new URL('worker/profiles.mjs', project), 'utf8') + '\n'
  + await readFile(new URL('worker/index.mjs', project), 'utf8'));
try {
  const hosting = await readFile(new URL('.openai/hosting.json', project));
  await mkdir(new URL('dist/.openai/', project), { recursive: true });
  await writeFile(new URL('dist/.openai/hosting.json', project), hosting);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
const assets = {
  '/': ['text/html', await readFile('src/index.html', 'utf8')],
  '/estilo.css': ['text/css', await readFile('src/estilo.css', 'utf8')],
  '/catalogo.js': ['text/javascript', await readFile('src/catalogo.js', 'utf8')]
};
await mkdir('dist/server', {recursive:true});
const worker = await readFile('src/worker.js', 'utf8');
await writeFile('dist/server/index.js', worker.replace("import assets from './assets.js';", () => 'const assets = ' + JSON.stringify(assets) + ';'));
await mkdir("dist/.openai", {recursive:true});
await cp(".openai/hosting.json", "dist/.openai/hosting.json");

/**
 * build-html.mjs — assembles the single self-contained HTML file:
 * inlines the bundled JS (game + Phaser) into a static page. No external requests.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const bundlePath = new URL('./dist/race.bundle.js', import.meta.url).pathname;
// output default: ./turbo-circuit.html next to this script; override with SG_OUT env var
const outPath = process.env.SG_OUT ?? new URL('./turbo-circuit.html', import.meta.url).pathname;

let js = readFileSync(bundlePath, 'utf8');
// prevent premature </script> termination inside the bundle
js = js.replace(/<\/script/gi, '<\\/script');

const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#1c2a12">
<title>TURBO CIRCUIT — Top-Down Racer</title>
<style>
  html, body {
    margin: 0; padding: 0; height: 100%;
    background: #0c1408; overflow: hidden;
    touch-action: none; -webkit-user-select: none; user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  #app { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
  #app canvas { touch-action: none; }
</style>
</head>
<body>
<div id="app"></div>
<script>${js}</script>
</body>
</html>
`;

writeFileSync(outPath, html);
console.log(`OK: ${outPath} (${(html.length / 1024 / 1024).toFixed(2)} MB)`);

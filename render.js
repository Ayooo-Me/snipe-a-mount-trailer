// Parallel shard renderer: renders frames [start, end) for a given mode & writes JPEGs to out dir.
let chromium; try { chromium = require('playwright').chromium; } catch (e) { chromium = require('playwright-core').chromium; }
const http = require('http');
const fs = require('fs');
const path = require('path');

const mode = process.argv[2] || 'wide'; // 'wide' or 'vert'
const start = parseInt(process.argv[3] || '0', 10);
const end = parseInt(process.argv[4] || '96', 10);
const outDir = process.argv[5] || `out_${mode}_${start}`;
const FPS = 24;

outDir = `${outDir}/${mode}`;
fs.mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];
  const f = path.join(__dirname, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: mode === 'vert' ? 1080 : 1920, height: mode === 'vert' ? 1920 : 1080 }, deviceScaleFactor: 1 });
  const url = `http://127.0.0.1:${port}/index.html?v=${mode === 'vert' ? '1' : '0'}`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready===true', null, { timeout: 60000 });
  for (let i = start; i < end; i++) {
    await page.evaluate(t => window.__renderAt(t), i / FPS);
    await page.screenshot({ path: path.join(outDir, `f_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 94 });
  }
  await browser.close();
  server.close();
  console.log(`Rendered ${mode} ${start}-${end} -> ${outDir}`);
})().catch(e => { console.error(e); process.exit(1); });

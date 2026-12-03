#!/usr/bin/env node
/* =====================================================================
   tools/serve.mjs · 零依赖本地静态服务
   ---------------------------------------------------------------------
   用法： node tools/serve.mjs [端口]     默认 5173
   打开： http://127.0.0.1:5173/web/
   为什么不用 file:// ：
     双击 index.html 也能跑（本项目刻意不用 ES Module），
     但在手机上调试、或以后接真接口时，必须走 http 才不会被浏览器拦。
   ===================================================================== */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || 5173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.csv': 'text/csv; charset=utf-8', '.md': 'text/plain; charset=utf-8'
};

http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel === '/') { res.writeHead(302, { Location: '/web/' }).end(); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end('Forbidden'); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 ' + rel); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(buf);
  });
}).listen(PORT, () => {
  console.log(`\n  社区菜品库 · 本地预览`);
  console.log(`  http://127.0.0.1:${PORT}/web/\n`);
  console.log(`  厨房口令 123456   ·   Ctrl+C 停止\n`);
});

// Local stand-in for Vercel: serves public/ and api/chat.
import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

import chat from './api/chat.js';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const PORT = 3000;

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/api/chat') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try {
      req.body = JSON.parse(raw);
    } catch {
      req.body = null;
    }
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(data));
    };
    await chat(req, res);
    return;
  }
  const file = join('public', normalize(path === '/' ? '/index.html' : path));
  if (!existsSync(file)) {
    res.writeHead(404).end('Not found');
    return;
  }
  res.writeHead(200, { 'content-type': `${TYPES[extname(file)] ?? 'text/plain'}; charset=utf-8` });
  createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));

/**
 * Serves dist/ on 127.0.0.1 the way Cloudflare Pages does, for the browser
 * checks that run against the production build (verify-hydration,
 * verify-agent-clicks): /x answers x.html, then x/index.html, and any path
 * with neither gets 404.html with status 404.
 */
import { createServer } from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { resolve, dirname, join, extname, sep } from 'path';
import { fileURLToPath } from 'url';

export const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../../dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

/** Resolves to { server, port }; close the server when done. */
export function startDistServer() {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      const candidates = urlPath === '/' ? ['index.html'] : [urlPath, `${urlPath}.html`, join(urlPath, 'index.html')];
      let file = null;
      for (const candidate of candidates) {
        const path = resolve(DIST, `.${sep}${candidate}`);
        if ((path === DIST || path.startsWith(DIST + sep)) && existsSync(path) && statSync(path).isFile()) {
          file = path;
          break;
        }
      }
      const status = file ? 200 : 404;
      file ??= join(DIST, '404.html');
      res.writeHead(status, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => resolveServer({ server, port: server.address().port }));
  });
}

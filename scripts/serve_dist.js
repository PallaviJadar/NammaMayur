const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
};

function createSpaServer(distDir, port, name) {
  const server = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url, `http://localhost:${port}`);
    let reqPath = decodeURIComponent(parsedUrl.pathname);
    let filePath = path.join(distDir, reqPath);

    fs.stat(filePath, (err, stats) => {
      if (!err && stats.isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType, 'Access-Control-Allow-Origin': '*' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        // SPA Fallback to index.html
        const indexPath = path.join(distDir, 'index.html');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        fs.createReadStream(indexPath).pipe(res);
      }
    });
  });

  server.listen(port, () => {
    console.log(`[${name}] Static SPA Server running at http://localhost:${port}`);
  });
  return server;
}

const root = path.resolve(__dirname, '..');
createSpaServer(path.join(root, 'apps/user-app/dist'), 5001, 'Customer Web (5001)');
createSpaServer(path.join(root, 'apps/admin-app/dist'), 5002, 'Admin Web (5002)');
createSpaServer(path.join(root, 'apps/rider-app/dist'), 5003, 'Rider Web (5003)');

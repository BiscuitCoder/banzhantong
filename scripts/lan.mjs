// Share the loopback-only production server on the home Wi-Fi, not VPN interfaces.
import { networkInterfaces } from 'node:os';
import { createServer, request } from 'node:http';

const prefix = '192.168.31.';
const lan = Object.values(networkInterfaces()).flat().find(ip => ip?.address.startsWith(prefix));
const port = 43187;
if (lan && !process.env.ALBUM_HOST) {
  const host = lan.address + ':' + port;
  const server = createServer((req, res) => {
    if (!req.socket.remoteAddress?.startsWith(prefix) || req.headers.host !== host) {
      res.writeHead(403).end();
      return;
    }
    const headers = { ...req.headers, 'x-album-lan': '1' };
    delete headers.authorization;
    const upstream = request({ hostname: '127.0.0.1', port, path: req.url, method: req.method, headers }, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.on('error', () => res.writeHead(502).end());
    req.pipe(upstream);
  }).listen(port, lan.address, () => console.log('局域网相册 http://' + host));
  server.unref();
  process.once('SIGTERM', () => server.close());
  process.once('SIGINT', () => server.close());
}

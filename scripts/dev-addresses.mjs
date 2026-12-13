import { networkInterfaces } from 'node:os';

const host = process.env.ALBUM_HOST || '0.0.0.0';
if (host !== '0.0.0.0') {
  console.log(`相册地址  http://${host}:43187`);
} else {
  console.log('本机访问  http://127.0.0.1:43187');
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    if (/^(utun|tun|tap|feth|docker|veth|vmnet|bridge|wg)/i.test(name)) continue;
    for (const ip of addresses) {
      if (ip.family === 'IPv4' && !ip.internal && !ip.address.startsWith('169.254.')) {
        console.log(`局域网    http://${ip.address}:43187  (${name})`);
      }
    }
  }
}

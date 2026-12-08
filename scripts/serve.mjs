import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import worker from '../dist/server/index.js';

const port = Number(process.env.PORT || 4173);
const env = { BRAVE_SEARCH_API_KEY: process.env.BRAVE_SEARCH_API_KEY };

createServer(async (incoming, outgoing) => {
  try {
    const method = incoming.method || 'GET';
    const host = incoming.headers.host || 'localhost:' + port;
    const url = new URL('http://' + host);
    const target = new URL(incoming.url || '/', url);
    if (target.origin !== url.origin) {
      outgoing.writeHead(400).end();
      return;
    }
    const init = { method, headers: incoming.headers };
    if (method !== 'GET' && method !== 'HEAD') {
      init.body = Readable.toWeb(incoming);
      init.duplex = 'half';
    }
    const response = await worker.fetch(new Request(target, init), env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch {
    outgoing.writeHead(500).end('Internal server error');
  }
}).listen(port, '0.0.0.0', () => {
  console.log('Sourcing Desk listening on port ' + port);
});

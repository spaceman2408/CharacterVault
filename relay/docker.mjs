import { createServer } from 'node:http';
import { attachRelay } from './local.mjs';

const server = createServer((_, response) => response.writeHead(426).end());
attachRelay(server);
server.listen(8787, '127.0.0.1');

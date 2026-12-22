// @vitest-environment node
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { attachRelay } from '../../relay/local.mjs';

let server: Server;
let base: string;
const open: WebSocket[] = [];

beforeEach(async () => {
  server = createServer();
  attachRelay(server);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/companion-room/`;
});

afterEach(() => {
  for (const socket of open.splice(0)) socket.terminate();
  server.close();
});

function join(id: string, side: string) {
  const socket = new WebSocket(`${base}${id}?side=${side}`);
  open.push(socket);
  const queue: string[] = [];
  const waiting: ((text: string) => void)[] = [];
  socket.on('error', () => {});
  socket.on('message', data => {
    const next = waiting.shift();
    if (next) next(data.toString());
    else queue.push(data.toString());
  });
  return { socket, next: () => queue.length ? Promise.resolve(queue.shift()!) : new Promise<string>(resolve => waiting.push(resolve)) };
}

it('introduces both sides of a pairing, passes frames on and reports who left', async () => {
  const room = 'a'.repeat(64);
  const st = join(room, 'st');
  expect(JSON.parse(await st.next())).toEqual({ st: 1, vault: 0 });
  const vault = join(room, 'vault');
  expect(JSON.parse(await vault.next())).toEqual({ st: 1, vault: 1 });
  expect(JSON.parse(await st.next())).toEqual({ st: 1, vault: 1 });

  st.socket.send(Buffer.from('frame'));
  expect(await vault.next()).toBe('frame');
  st.socket.send('ping');
  expect(await st.next()).toBe('pong');

  vault.socket.close();
  expect(JSON.parse(await st.next())).toEqual({ st: 1, vault: 0 });
});

it('keeps pairings apart and refuses anything that is not a pairing', async () => {
  const one = join('a'.repeat(64), 'st');
  const other = join('b'.repeat(64), 'vault');
  expect(JSON.parse(await one.next())).toEqual({ st: 1, vault: 0 });
  expect(JSON.parse(await other.next())).toEqual({ st: 0, vault: 1 });

  const bad = join('short', 'st');
  const refused = await new Promise(resolve => bad.socket.on('unexpected-response', (_, response) => resolve(response.statusCode)));
  expect(refused).toBe(404);
});

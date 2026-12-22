import { WebSocketServer } from 'ws';

const MAX_FRAME = 300_000;
const MAX_SOCKETS = 8;
const PATH = /\/companion-room\/([\da-f]{64})$/;

/** The relay of `worker.js` for a self-hosted Vault, answering on the server that serves the app. */
export function attachRelay(server) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME });
  const rooms = new Map();
  const alive = new WeakSet();

  function send(room, data, except) {
    for (const socket of room.keys()) {
      if (socket !== except && socket.readyState === socket.OPEN) socket.send(data);
    }
  }

  function announce(room) {
    const count = side => [...room.values()].filter(value => value === side).length;
    send(room, JSON.stringify({ st: count('st'), vault: count('vault') }));
  }

  server.on('upgrade', (request, connection, head) => {
    const url = new URL(request.url, 'http://localhost');
    if (!url.pathname.includes('/companion-room/')) return;
    const id = url.pathname.match(PATH)?.[1];
    const side = url.searchParams.get('side');
    if (!id || !['st', 'vault'].includes(side)) return connection.end('HTTP/1.1 404 Not Found\r\n\r\n');
    if (rooms.get(id)?.size >= MAX_SOCKETS) return connection.end('HTTP/1.1 429 Too Many Requests\r\n\r\n');
    sockets.handleUpgrade(request, connection, head, socket => {
      const room = rooms.get(id) ?? new Map();
      rooms.set(id, room.set(socket, side));
      alive.add(socket);
      socket.on('pong', () => alive.add(socket));
      socket.on('error', () => socket.terminate());
      socket.on('message', (data, binary) => {
        if (binary) send(room, data, socket);
        else if (data.toString() === 'ping') socket.send('pong');
        else socket.close(1009, 'Unsupported frame');
      });
      socket.on('close', () => {
        room.delete(socket);
        if (room.size) announce(room);
        else rooms.delete(id);
      });
      announce(room);
    });
  });

  const sweep = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!alive.delete(socket)) socket.terminate();
      else socket.ping();
    }
  }, 30_000);
  sweep.unref();
  server.on('close', () => clearInterval(sweep));
}

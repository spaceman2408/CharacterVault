import { DurableObject } from 'cloudflare:workers';

const MAX_FRAME = 300_000;
const MAX_SOCKETS = 8;

/** Passes encrypted frames between the tabs of one pairing. It cannot read them and stores nothing. */
export class CompanionRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Answered without waking the room, so idle pairings cost nothing.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fetch(request) {
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Too many tabs', { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [new URL(request.url).searchParams.get('side')]);
    this.announce();
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket, data) {
    if (typeof data === 'string' || data.byteLength > MAX_FRAME) return socket.close(1009, 'Unsupported frame');
    this.send(data, socket);
  }

  webSocketClose(socket) {
    try { socket.close(); } catch { /* Already closed. */ }
    this.announce(socket);
  }

  webSocketError(socket) {
    this.announce(socket);
  }

  announce(gone) {
    const count = side => this.ctx.getWebSockets(side).filter(socket => socket !== gone).length;
    this.send(JSON.stringify({ st: count('st'), vault: count('vault') }), gone);
  }

  send(data, except) {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === except) continue;
      try { socket.send(data); } catch { /* Its close event follows. */ }
    }
  }
}

/** Answers `<vault>/companion-room/<id>?side=st|vault`, or returns null for any other path. */
export async function companionRoom(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.includes('/companion-room/')) return null;
  const id = url.pathname.match(/\/companion-room\/([\da-f]{64})$/)?.[1];
  if (!id || !['st', 'vault'].includes(url.searchParams.get('side'))) return new Response('Not found', { status: 404 });
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  const { success } = await env.ROOM_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' });
  if (!success) return new Response('Too many connections', { status: 429 });
  return env.ROOMS.get(env.ROOMS.idFromName(id)).fetch(request);
}

export default {
  async fetch(request, env) {
    return await companionRoom(request, env) ?? new Response('Not found', { status: 404 });
  },
};

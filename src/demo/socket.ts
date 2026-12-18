/* Demo mode: a stand-in for the Socket.IO chat socket. Live events come from the demo router. */
import { demoBus } from './bus';

type Handler = (...args: unknown[]) => void;
type Ack = (err: Error | null, ack?: { ok: boolean }) => void;

export interface DemoSocket {
  connected: boolean;
  on(event: string, handler: Handler): DemoSocket;
  off(event: string, handler?: Handler): DemoSocket;
  emit(event: string, ...args: unknown[]): DemoSocket;
  timeout(ms: number): { emit(event: string, payload: unknown, ack?: Ack): void };
  connect(): DemoSocket;
  disconnect(): DemoSocket;
  removeAllListeners(): DemoSocket;
}

export function createDemoSocket(): DemoSocket {
  const handlers = new Map<string, Set<Handler>>();
  const fire = (event: string, ...args: unknown[]) => handlers.get(event)?.forEach((h) => h(...args));
  let stopBus: (() => void) | null = null;

  const socket: DemoSocket = {
    connected: false,
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)?.add(handler);
      return socket;
    },
    off(event, handler) {
      if (handler) handlers.get(event)?.delete(handler);
      else handlers.delete(event);
      return socket;
    },
    emit(_event, ...args) {
      const ack = args.find((a): a is Ack => typeof a === 'function');
      ack?.(null, { ok: true });
      return socket;
    },
    timeout() {
      return {
        emit(_event: string, _payload: unknown, ack?: Ack) {
          setTimeout(() => ack?.(null, { ok: true }), 0);
        },
      };
    },
    connect() {
      if (socket.connected) return socket;
      stopBus = demoBus.on((event, payload) => fire(event, payload));
      // Connect on the next tick, after realtime.ts has added its handlers.
      setTimeout(() => {
        socket.connected = true;
        fire('connect');
      }, 0);
      return socket;
    },
    disconnect() {
      stopBus?.();
      stopBus = null;
      if (socket.connected) {
        socket.connected = false;
        fire('disconnect');
      }
      return socket;
    },
    removeAllListeners() {
      handlers.clear();
      return socket;
    },
  };
  return socket.connect();
}

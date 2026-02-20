import { io, Socket } from 'socket.io-client';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';

class SocketClient {
  private socket: Socket | null = null;
  private _state: ConnectionState = 'disconnected';
  private listeners = new Map<string, Set<Function>>();

  get state() { return this._state; }

  connect(token: string): void {
    if (this.socket?.connected) return;
    this._state = 'connecting';

    this.socket = io(window.location.origin, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this._state = 'connected';
      this.notifyListeners('connection_state', 'connected');
    });

    this.socket.on('disconnect', () => {
      this._state = 'disconnected';
      this.notifyListeners('connection_state', 'disconnected');
    });

    this.socket.on('connect_error', (err) => {
      console.error('[SOCKET] Connection error:', err.message);
      this._state = 'disconnected';
      this.notifyListeners('connection_state', 'disconnected');
    });

    // Forward all server events
    for (const event of Object.values(SERVER_EVENTS)) {
      this.socket.on(event, (data: any) => {
        this.notifyListeners(event, data);
      });
    }
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this._state = 'disconnected';
  }

  emit(event: string, data?: any): void {
    this.socket?.emit(event, data || {});
  }

  on(event: string, callback: Function): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  off(event: string, callback: Function): void {
    this.listeners.get(event)?.delete(callback);
  }

  private notifyListeners(event: string, data: any): void {
    this.listeners.get(event)?.forEach(cb => cb(data));
  }
}

export const socketClient = new SocketClient();

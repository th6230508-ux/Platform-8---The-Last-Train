type Listener = (payload: unknown) => void;

export class WSClient {
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<Listener>>();
  public playerId = '';
  public connected = false;
  private reconnectTimer: number | null = null;
  private intentionalClose = false;

  public connect(): Promise<string> {
    this.intentionalClose = false;
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN && this.playerId) {
        resolve(this.playerId);
        return;
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const sock = new WebSocket(url);
      this.ws = sock;

      const onWelcome = (payload: unknown) => {
        const data = payload as { playerId: string };
        this.playerId = data.playerId;
        this.connected = true;
        this.off('welcome', onWelcome);
        resolve(this.playerId);
      };
      this.on('welcome', onWelcome);

      sock.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as { type: string; payload: unknown };
          const set = this.listeners.get(parsed.type);
          if (set) {
            set.forEach((fn) => fn(parsed.payload));
          }
        } catch {
          // Ignore malformed message
        }
      };

      sock.onerror = () => {
        if (!this.connected) reject(new Error('WebSocket connection failed'));
      };

      sock.onclose = () => {
        this.connected = false;
        this.emitLocal('disconnected', {});
        if (!this.intentionalClose && !this.reconnectTimer) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.connect().catch(() => {});
          }, 2000);
        }
      };
    });
  }

  public send(type: string, payload: Record<string, unknown> = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
    }
  }

  public on(type: string, fn: Listener): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
    return () => this.off(type, fn);
  }

  public off(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn);
  }

  private emitLocal(type: string, payload: unknown) {
    this.listeners.get(type)?.forEach((fn) => fn(payload));
  }

  public disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }
}

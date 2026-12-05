import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

// Tiempo real: WebSocket a /api/portal/ws (mismo sitio; la cookie de sesión viaja sola). Solo avisa de SU chat.
@Injectable({ providedIn: 'root' })
export class Rt {
  readonly events = new Subject<{ type: string; client_id?: string }>();
  readonly connected = signal(false);
  private ws: WebSocket | null = null; private delay = 1000; private retry: ReturnType<typeof setTimeout> | null = null; private on = false;
  start() { if (this.on) return; this.on = true; this.open(); }
  stop() { this.on = false; if (this.retry) clearTimeout(this.retry); this.ws?.close(); this.ws = null; this.connected.set(false); }
  private open() {
    if (!this.on || this.ws) return;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/portal/ws`);
    this.ws = ws;
    ws.onopen = () => { this.delay = 1000; this.connected.set(true); };
    ws.onmessage = (m) => { try { const e = JSON.parse(String(m.data)); if (e && e.type) this.events.next(e); } catch { /* ignorar */ } };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.connected.set(false);
      if (!this.on) return;
      this.retry = setTimeout(() => this.open(), this.delay); this.delay = Math.min(this.delay * 2, 30000);
    };
    ws.onerror = () => {};
  }
}

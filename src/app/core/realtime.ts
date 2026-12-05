import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

export interface RtEvent { type: 'hello' | 'message' | 'conversation'; client_id?: string; conversation_id?: string; message_id?: string; direction?: string; action?: string; at?: number }

// Tiempo real del panel: WebSocket a /api/ws del mismo origen (la cookie de sesión viaja sola; el backend revisa el origen).
// Los eventos solo avisan qué cambió; cada pantalla vuelve a pedir sus datos a la API. Se reconecta solo.
@Injectable({ providedIn: 'root' })
export class Realtime {
  readonly events = new Subject<RtEvent>();
  readonly connected = signal(false);
  private ws: WebSocket | null = null;
  private delay = 1000;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  start() {
    if (this.running) return;
    this.running = true; this.open();
    document.addEventListener('visibilitychange', this.onVisible);
  }
  stop() {
    this.running = false;
    document.removeEventListener('visibilitychange', this.onVisible);
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.ws?.close(); this.ws = null; this.connected.set(false);
  }
  // Al volver a la pestaña, si el socket se cayó, se reconecta enseguida.
  private onVisible = () => { if (!document.hidden && this.running && !this.ws) { this.delay = 1000; this.open(); } };

  private open() {
    if (!this.running || this.ws) return;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`);
    this.ws = ws;
    ws.onopen = () => { this.delay = 1000; this.connected.set(true); };
    ws.onmessage = (m) => { try { const ev = JSON.parse(String(m.data)) as RtEvent; if (ev && ev.type) this.events.next(ev); } catch { /* ignorar */ } };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.connected.set(false);
      if (!this.running) return;
      this.retry = setTimeout(() => this.open(), this.delay);
      this.delay = Math.min(this.delay * 2, 30000);
    };
    ws.onerror = () => { /* onclose se encarga */ };
  }
}

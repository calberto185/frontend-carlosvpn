import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';
import { Auth } from './auth';

// Cuántos pagos esperan que alguien los revise (se muestra como contador en el menú).
@Injectable({ providedIn: 'root' })
export class Attention {
  private api = inject(Api); private auth = inject(Auth);
  n = signal(0); oldest = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;
  async refresh() {
    if (!this.auth.can('payments', 'view')) { this.n.set(0); return; }
    try { const r = await this.api.get('/api/payments/summary'); this.n.set(r.attention || 0); this.oldest.set(r.oldest_minutes || 0); } catch { /* el contador es informativo */ }
  }
  start() { this.stop(); this.refresh(); this.timer = setInterval(() => this.refresh(), 60000); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}

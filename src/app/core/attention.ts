import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';
import { Auth } from './auth';
import { Realtime } from './realtime';
import { Subscription } from 'rxjs';
import { LoadingService } from '../shared/loading.service';
import { I18n } from '../i18n/i18n';
import { Sound } from './sound';

// Contadores del menú: pagos que esperan revisión y mensajes de clientes sin leer.
@Injectable({ providedIn: 'root' })
export class Attention {
  private api = inject(Api); private auth = inject(Auth); private rt = inject(Realtime); private ui = inject(LoadingService); private i18n = inject(I18n); private sound = inject(Sound);
  private sub: Subscription | null = null; private soon: ReturnType<typeof setTimeout> | null = null;
  n = signal(0); oldest = signal(0); unread = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;
  async refresh() {
    if (this.auth.can('payments', 'view')) {
      try { const r = await this.api.get('/api/payments/summary'); this.n.set(r.attention || 0); this.oldest.set(r.oldest_minutes || 0); } catch { /* el contador es informativo */ }
    } else this.n.set(0);
    if (this.auth.can('messages', 'view')) {
      try { const r = await this.api.get('/api/inbox/unread'); this.unread.set(r.unread || 0); } catch { /* informativo */ }
    } else this.unread.set(0);
  }
  // Los mensajes llegan en tiempo real (WebSocket); el repaso cada 60 s es solo de respaldo (y para los pagos).
  start() {
    this.stop(); this.refresh();
    this.timer = setInterval(() => { if (!document.hidden) this.refresh(); }, 60000);
    this.sub = this.rt.events.subscribe((e: any) => {
      // Un cliente subió su comprobante: aviso en pantalla (además del contador del menú).
      if (e.type === 'payment' && e.action === 'reported') this.ui.info(this.i18n.t('pay.newReported'), this.i18n.t('pay.newReportedHint'));
      // Mensaje nuevo de un cliente: sonido (se puede silenciar en el chat 🔔).
      if (e.type === 'message' && e.direction === 'in' && !e.action && this.auth.can('messages', 'view')) this.sound.play();
      if (e.type !== 'message' && e.type !== 'conversation' && e.type !== 'payment') return;
      if (this.soon) clearTimeout(this.soon);
      this.soon = setTimeout(() => this.refresh(), 300); // varios eventos seguidos → una sola consulta
    });
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.sub?.unsubscribe(); this.sub = null; }
}

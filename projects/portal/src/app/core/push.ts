import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';

// Notificaciones push del navegador. En iPhone/iPad solo funcionan con la web añadida a la pantalla de inicio (iOS 16.4+).
@Injectable({ providedIn: 'root' })
export class Push {
  private api = inject(Api);
  readonly supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  readonly ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
  readonly standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);
  readonly enabled = signal(false);
  readonly denied = signal(typeof Notification !== 'undefined' && Notification.permission === 'denied');

  private async reg() { return navigator.serviceWorker.register('/sw.js', { scope: '/' }); }
  async refresh() {
    if (!this.supported) return;
    try { const r = await navigator.serviceWorker.getRegistration('/'); const s = r ? await r.pushManager.getSubscription() : null; this.enabled.set(!!s); if (s) this.api.post('/api/portal/push/subscribe', { subscription: s.toJSON() }).catch(() => {}); } catch { /* sin push */ }
  }
  async enable(): Promise<boolean> {
    if (!this.supported) return false;
    const perm = await Notification.requestPermission();
    this.denied.set(perm === 'denied');
    if (perm !== 'granted') return false;
    const r = await this.reg();
    await navigator.serviceWorker.ready;
    const { key } = await this.api.get<{ key: string }>('/api/portal/push/key');
    let s = await r.pushManager.getSubscription();
    if (!s) s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) as BufferSource });
    await this.api.post('/api/portal/push/subscribe', { subscription: s.toJSON() });
    this.enabled.set(true);
    return true;
  }
  async disable() {
    const r = await navigator.serviceWorker.getRegistration('/');
    const s = r ? await r.pushManager.getSubscription() : null;
    if (s) { await this.api.post('/api/portal/push/unsubscribe', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); }
    this.enabled.set(false);
  }
  test() { return this.api.post('/api/portal/push/test', {}); }
}
function b64uToBytes(s: string) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out;
}

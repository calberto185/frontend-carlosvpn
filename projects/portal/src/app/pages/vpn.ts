import { RouterLink } from '@angular/router';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { Session } from '../core/session';
import { I18n, TPipe } from '../core/i18n';

const GB = 1024 ** 3;
const ONLINE_MS = 3 * 60000;

// Mi VPN: cada suscripción con su estado, vencimiento, consumo, conexión, dispositivos y app (en vivo),
// y la ventana «Conectar» con el QR, el enlace, el botón para añadirla a Happ y las descargas.
@Component({
  selector: 'p-vpn',
  imports: [TPipe, RouterLink],
  template: `
    <div class="flex items-center gap-2 mb-3">
      <h1 class="text-2xl grow">{{ 'vpn.hello' | t }}, {{ s.me()?.client?.name }}</h1>
      <button class="btn btn-ghost btn-sm" [disabled]="busy()" (click)="load(true)">↻</button>
    </div>
    @if (error()) { <div class="alert alert-warning text-sm mb-3">{{ 'common.error' | t }}</div> }
    @if (data(); as d) {
      <a class="btn btn-error btn-outline w-full mb-3" routerLink="/falla">🚨 {{ 'pn.title' | t }}</a>
      @if (d.pending_payments) { <div class="alert alert-info text-sm mb-3">⏳ {{ 'vpn.pending' | t }}</div> }
      @for (x of d.subscriptions; track x.id) {
        <div class="card bg-base-100 shadow mb-3"><div class="card-body p-4 gap-3">
          <div class="flex items-start gap-2">
            <div class="grow min-w-0">
              <div class="font-semibold text-lg truncate">{{ x.label || x.plan_name || ('vpn.subscription' | t) }}</div>
              @if (x.plan_name && x.label) { <div class="text-xs opacity-60">{{ x.plan_name }}</div> }
            </div>
            <span class="badge" [class]="badge(x)">{{ ('st.' + state(x)) | t }}</span>
          </div>
          <div class="grid grid-cols-2 gap-3 text-sm">
            <div><div class="opacity-60 text-xs">{{ 'vpn.expires' | t }}</div><div class="font-medium">{{ i18n.day(x.expires_at) }}</div>
              <div class="text-xs" [class.text-error]="x.days_left <= 3">{{ daysText(x.days_left) }}</div></div>
            @if (x.live?.available) {
              <div><div class="opacity-60 text-xs">{{ 'vpn.traffic' | t }}</div><div class="font-medium">{{ bytes(x.live.used_bytes) }} / {{ x.live.limit_bytes ? bytes(x.live.limit_bytes) : '∞' }}</div>
                @if (x.live.limit_bytes) { <progress class="progress h-1.5 w-full" [class]="pct(x.live) >= 90 ? 'progress-error' : 'progress-primary'" [value]="pct(x.live)" max="100"></progress> }</div>
              <div><div class="opacity-60 text-xs">{{ 'vpn.connection' | t }}</div>
                @if (online(x.live)) { <div class="text-success font-medium">● {{ 'vpn.online' | t }}</div> } @else { <div>{{ x.live.online_at ? i18n.rel(x.live.online_at) : ('vpn.never' | t) }}</div> }
                @if (x.live.last_node) { <div class="text-xs opacity-60">{{ x.live.last_node }}</div> }</div>
              <div><div class="opacity-60 text-xs">{{ 'vpn.devices' | t }}</div><div class="font-medium">{{ x.live.devices.length }}{{ x.live.hwid_limit ? ' / ' + x.live.hwid_limit : '' }}</div></div>
            } @else { <div class="col-span-2 text-xs opacity-70">{{ 'vpn.noLive' | t }}</div> }
          </div>
          <div class="flex flex-wrap gap-2">
            @if (x.status !== 'suspended') { <button class="btn btn-primary btn-sm grow" (click)="openAccess(x)">📲 {{ 'vpn.connect' | t }}</button> }
            @if (x.live?.available) { <button class="btn btn-sm" (click)="devs.set(devs() === x.id ? '' : x.id)">📱 {{ 'vpn.devices' | t }}</button> }
            @if (s.me()?.bot_url) { <a class="btn btn-sm btn-outline" [href]="s.me().bot_url" target="_blank" rel="noopener">🔄 {{ 'vpn.renew' | t }}</a> }
          </div>
          @if (devs() === x.id) {
            <div class="bg-base-200 rounded-box p-3 text-sm">
              @for (d of x.live.devices; track d.id; let i = $index) {
                <div class="flex items-center gap-2 py-1"><span class="grow">{{ i + 1 }}. {{ d.model || d.platform || '?' }} <span class="opacity-60">{{ d.platform }} {{ d.os_version }}</span></span>
                  <button class="btn btn-xs btn-ghost text-error" (click)="removeDevice(x, d)">{{ 'vpn.remove' | t }}</button></div>
              } @empty { <div class="opacity-60">{{ 'vpn.noDevices' | t }}</div> }
              <div class="text-xs opacity-60 mt-1">{{ 'vpn.devicesHint' | t }}</div>
            </div>
          }
        </div></div>
      } @empty {
        <div class="card bg-base-100 shadow"><div class="card-body items-center text-center">
          <div class="text-4xl">🛡</div><p>{{ 'vpn.none' | t }}</p>
          @if (trial()?.ok) {
            <div class="border border-success/40 bg-success/10 rounded-box p-3 w-full max-w-sm my-2">
              <div class="font-semibold">🎁 {{ 'trial.offer' | t }}</div>
              <div class="text-sm opacity-80 mb-2">{{ tt('trial.offerText', trial().days) }}</div>
              <button class="btn btn-success w-full" [disabled]="claiming()" (click)="claimTrial()">@if (claiming()) { <span class="loading loading-spinner loading-sm"></span> } {{ 'trial.claim' | t }}</button>
            </div>
          } @else if (trialMsg()) { <div class="alert alert-warning text-sm max-w-sm">{{ trialMsg() }}</div> }
          @if (s.me()?.bot_url) { <a class="btn btn-primary" [href]="s.me().bot_url" target="_blank" rel="noopener">{{ 'vpn.buy' | t }}</a> }
        </div></div>
      }
    } @else if (!error()) { <div class="skeleton h-48 w-full"></div> }

    @if (access(); as a) {
      <div class="modal modal-open" (click)="access.set(null)"><div class="modal-box max-w-md" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-2">📲 {{ 'vpn.connectTitle' | t }}</h3>
        <ol class="text-sm list-decimal ms-5 space-y-1 mb-3">
          <li>{{ 'vpn.step1' | t }}</li><li>{{ 'vpn.step2' | t }}</li><li>{{ 'vpn.step3' | t }}</li>
        </ol>
        <a class="btn btn-primary w-full mb-2" routerLink="/aplicaciones" (click)="access.set(null)">📲 {{ 'vpn.appsPage' | t }}</a>
        <button class="btn btn-outline w-full mb-3" (click)="openHapp(a.happ)">⚡ {{ 'vpn.addHapp' | t }}</button>
        <div class="text-center"><img [src]="a.qr" alt="QR" class="w-56 h-56 mx-auto bg-white rounded" /><div class="text-xs opacity-60 mt-1">{{ 'vpn.qrHint' | t }}</div></div>
        <div class="flex gap-2 mt-3"><code class="mono text-xs bg-base-200 rounded p-2 grow break-all">{{ a.url }}</code><button class="btn btn-sm" (click)="copy(a.url)">{{ copied() ? '✓' : ('vpn.copy' | t) }}</button></div>
        <p class="text-xs text-warning mt-2">⚠️ {{ 'vpn.private' | t }}</p>
        <div class="modal-action"><button class="btn" (click)="access.set(null)">{{ 'common.close' | t }}</button></div>
      </div></div>
    }`,
})
export class Vpn implements OnInit {
  private api = inject(Api);
  s = inject(Session); i18n = inject(I18n);
  data = signal<any>(null); error = signal(false); busy = signal(false); access = signal<any>(null); devs = signal(''); copied = signal(false);
  platforms = signal<{ k: string; label: string; url: string }[]>([]);
  trial = signal<any>(null); claiming = signal(false); trialMsg = signal('');
  tt = (k: string, n: number) => this.i18n.t(k).replace('{n}', String(n));

  state = (x: any) => (x.status === 'suspended' ? 'suspended' : x.phase === 'grace' ? 'grace' : x.phase === 'expired' ? 'expired' : 'active');
  badge = (x: any) => ({ active: 'badge-success', grace: 'badge-warning', expired: 'badge-error', suspended: 'badge-error' } as Record<string, string>)[this.state(x)];
  bytes = (n: number) => { const v = Number(n || 0); return v >= GB ? `${(v / GB).toFixed(v >= 10 * GB ? 0 : 1)} GB` : `${Math.round(v / 1024 ** 2)} MB`; };
  pct = (l: any) => (l.limit_bytes ? Math.min(100, Math.round((l.used_bytes / l.limit_bytes) * 100)) : 0);
  online = (l: any) => !!l?.online_at && Date.now() - new Date(l.online_at).getTime() < ONLINE_MS;
  daysText = (n: number) => (n > 0 ? this.i18n.t('vpn.daysLeft').replace('{n}', String(n)) : n === 0 ? this.i18n.t('vpn.today') : this.i18n.t('vpn.daysOver').replace('{n}', String(-n)));

  ngOnInit() { this.load(); }
  async load(fresh = false) {
    this.busy.set(true);
    try {
      const d = await this.api.get('/api/portal/status', { fresh: fresh ? '1' : undefined }); this.data.set(d); this.error.set(false);
      if (!(d?.subscriptions || []).length) this.trial.set(await this.api.get('/api/portal/trial').catch(() => null)); else this.trial.set(null);
    }
    catch { this.error.set(true); } finally { this.busy.set(false); }
  }
  async openAccess(x: any) {
    const a = this.data()?.apps || {};
    const P = [['ios', 'iPhone'], ['ios_global', 'iPhone (🌍)'], ['android', 'Android'], ['android_apk', 'APK'], ['windows', 'Windows'], ['macos', 'Mac']];
    this.platforms.set(P.filter(([k]) => a[k]).map(([k, label]) => ({ k, label, url: a[k] })));
    try { this.access.set(await this.api.get(`/api/portal/subscriptions/${x.id}/access`)); this.copied.set(false); } catch { this.error.set(true); }
  }
  // Prueba gratis: se crea al instante y se abre la ventana «Conectar» con su QR.
  async claimTrial() {
    this.claiming.set(true); this.trialMsg.set('');
    try {
      const r = await this.api.post('/api/portal/trial', {});
      this.trial.set(null); await this.load(true);
      const sub = (this.data()?.subscriptions || []).find((x: any) => x.id === r.subscription_id);
      if (sub) await this.openAccess(sub);
    } catch (e: any) {
      const code = e?.body?.reason || e?.code || '';
      const k = `trial.no_${code}`; const t = this.i18n.t(k);
      this.trialMsg.set(t && t !== k ? t : this.i18n.t('trial.no_generic')); this.trial.set(null);
    } finally { this.claiming.set(false); }
  }
  // happ:// no pasa por [href] (Angular lo marca como inseguro): se abre desde aquí.
  openHapp(u: string) { if (/^happ:\/\/add\/https:\/\//.test(u || '')) location.href = u; }
  async copy(text: string) { try { await navigator.clipboard.writeText(text); this.copied.set(true); setTimeout(() => this.copied.set(false), 2000); } catch { /* sin portapapeles */ } }
  async removeDevice(x: any, d: any) {
    if (!confirm(this.i18n.t('vpn.removeAsk'))) return;
    try { await this.api.delete(`/api/portal/subscriptions/${x.id}/hwid/${encodeURIComponent(d.id)}`); await this.load(true); } catch { this.error.set(true); }
  }
}

import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, ApiError } from '../core/api';
import { Session } from '../core/session';
import { I18n, LANGS, TPipe } from '../core/i18n';

// Mi cuenta: datos, idioma, cambiar contraseña, dispositivos de confianza y cerrar sesión.
@Component({
  selector: 'p-account',
  imports: [FormsModule, TPipe],
  template: `
    <h1 class="text-2xl mb-3">👤 {{ 'acc.title' | t }}</h1>
    @if (s.me(); as m) {
      <div class="card bg-base-100 shadow mb-3"><div class="card-body p-4 text-sm gap-1">
        <div class="font-semibold text-base">{{ m.client.name }}</div>
        @if (m.client.email) { <div>📧 {{ m.client.email }}</div> }
        @if (m.client.telegram_username) { <div>✈️ @{{ m.client.telegram_username }}</div> }
        <div class="opacity-70 mt-1">{{ 'acc.loginWith' | t }}: <span class="mono">{{ logins() }}</span></div>
        <label class="form-control mt-2 max-w-xs"><span class="label-text">{{ 'acc.lang' | t }}</span>
          <select class="select select-bordered select-sm" [ngModel]="i18n.lang()" (ngModelChange)="setLang($event)">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
      </div></div>

      @if (ref(); as r) { @if (r.enabled) {
        <div class="card bg-base-100 shadow mb-3"><div class="card-body p-4 gap-2">
          <h2 class="font-semibold">🎁 {{ 'ref.title' | t }}</h2>
          <p class="text-sm">{{ i18n.t('ref.rule').replace('{off}', r.invitee_value).replace('{days}', r.referrer_days) }}</p>
          <div class="text-sm">{{ 'ref.code' | t }}: <b class="mono text-lg">{{ r.code }}</b></div>
          @for (l of refLinks(r); track l.k) {
            <div class="join w-full"><span class="join-item btn btn-sm no-animation w-24">{{ l.label }}</span><input class="input input-bordered input-sm join-item grow mono text-xs" [value]="l.url" readonly /><button class="btn btn-sm join-item" (click)="copy(l.url)">{{ 'ord.copy' | t }}</button></div>
          }
          <div class="stats stats-horizontal bg-base-200 text-sm">
            <div class="stat py-2 px-3"><div class="stat-title text-xs">{{ 'ref.invited' | t }}</div><div class="stat-value text-xl">{{ r.invited }}</div></div>
            <div class="stat py-2 px-3"><div class="stat-title text-xs">{{ 'ref.converted' | t }}</div><div class="stat-value text-xl">{{ r.converted }}</div></div>
            <div class="stat py-2 px-3"><div class="stat-title text-xs">{{ 'ref.days' | t }}</div><div class="stat-value text-xl">{{ r.days_earned }}</div></div>
          </div>
          @if (r.credit_days) { <p class="text-xs text-success">{{ i18n.t('ref.credit').replace('{days}', r.credit_days) }}</p> }
        </div></div>
      } }

      <div class="card bg-base-100 shadow mb-3"><div class="card-body p-4 gap-2">
        <h2 class="font-semibold">🔑 {{ 'acc.password' | t }}</h2>
        <p class="text-xs opacity-60">{{ 'acc.passwordSet' | t }}: {{ i18n.date(m.password_set_at) }}</p>
        @if (pwMsg()) { <div class="alert text-sm py-2" [class]="pwOk() ? 'alert-success' : 'alert-error'">{{ pwMsg() }}</div> }
        <form class="grid gap-2 max-w-sm" (ngSubmit)="changePw()">
          <input type="text" name="username" autocomplete="username" class="hidden" [value]="m.logins[0] || ''" readonly />
          <input class="input input-bordered input-sm" type="password" name="current" autocomplete="current-password" [placeholder]="'acc.current' | t" [(ngModel)]="cur" />
          <input class="input input-bordered input-sm" type="password" name="new" autocomplete="new-password" minlength="10" [placeholder]="'acc.new' | t" [(ngModel)]="nw" />
          <input class="input input-bordered input-sm" type="password" name="repeat" autocomplete="new-password" [placeholder]="'act.repeat' | t" [(ngModel)]="nw2" />
          <button class="btn btn-sm btn-primary" [disabled]="!cur || nw.length < 10 || nw !== nw2">{{ 'acc.change' | t }}</button>
        </form>
        <p class="text-xs opacity-60">{{ 'acc.forgot' | t }}</p>
      </div></div>

      <div class="card bg-base-100 shadow mb-3"><div class="card-body p-4 gap-2">
        <h2 class="font-semibold">💻 {{ 'acc.devices' | t }}</h2>
        <p class="text-xs opacity-60">{{ 'acc.devicesHint' | t }}</p>
        @for (d of m.devices; track d.id) {
          <div class="flex items-center gap-2 text-sm py-1"><span class="grow">{{ d.label }} @if (d.current) { <span class="badge badge-primary badge-sm">{{ 'acc.thisDevice' | t }}</span> }
            <span class="block text-xs opacity-60">{{ 'acc.lastUse' | t }}: {{ i18n.date(d.last_used) }}</span></span>
            <button class="btn btn-xs btn-ghost text-error" (click)="forget(d)">{{ 'acc.forget' | t }}</button></div>
        } @empty { <div class="text-sm opacity-60">—</div> }
      </div></div>

      <div class="flex flex-wrap gap-2">
        <button class="btn" (click)="s.logout()">🚪 {{ 'acc.logout' | t }}</button>
        <button class="btn btn-outline btn-error" (click)="logoutAll()">{{ 'acc.logoutAll' | t }}</button>
      </div>
      <p class="text-xs opacity-60 mt-3">{{ 'acc.idle' | t }}</p>
    }`,
})
export class Account {
  private api = inject(Api);
  ref = signal<any>(null);
  constructor() { this.api.get('/api/portal/referral').then((r) => this.ref.set(r)).catch(() => null); }
  refLinks = (r: any) => [{ k: 'tg', label: 'Telegram', url: r.links.telegram }, { k: 'wa', label: 'WhatsApp', url: r.links.whatsapp }, { k: 'web', label: 'Web', url: r.links.shop }].filter((x) => x.url);
  async copy(t: string) { try { await navigator.clipboard.writeText(t); } catch { prompt('', t); } }
  s = inject(Session); i18n = inject(I18n);
  langs = LANGS;
  cur = ''; nw = ''; nw2 = ''; pwMsg = signal(''); pwOk = signal(false);
  logins = () => (this.s.me()?.logins || []).map((x: string) => (/^\d+$/.test(x) || x.includes('@') ? x : '@' + x)).join(' · ');

  async setLang(l: string) { this.i18n.set(l); try { await this.api.patch('/api/portal/me', { lang: l }); } catch { /* solo visual */ } }
  async changePw() {
    this.pwMsg.set('');
    try { await this.api.post('/api/portal/password', { current: this.cur, password: this.nw }); this.pwOk.set(true); this.pwMsg.set(this.i18n.t('acc.changed')); this.cur = this.nw = this.nw2 = ''; await this.s.load(); }
    catch (e) { const c = (e as ApiError).code; this.pwOk.set(false); this.pwMsg.set(this.i18n.t(c === 'invalid_password' ? 'acc.wrongCurrent' : c === 'validation' ? 'act.weak' : 'common.error')); }
  }
  async forget(d: any) {
    if (!confirm(this.i18n.t('acc.forgetAsk'))) return;
    try { const r = await this.api.delete(`/api/portal/devices/${d.id}`); if (r.current) return this.s.logout(); await this.s.load(); } catch { /* */ }
  }
  async logoutAll() { if (confirm(this.i18n.t('acc.logoutAllAsk'))) await this.s.logout(true); }
}

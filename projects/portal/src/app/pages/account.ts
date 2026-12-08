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
        <div class="flex items-center gap-2"><h2 class="font-semibold grow">🔐 {{ 'mfa.title' | t }}</h2>
          <span class="badge badge-sm" [class]="m.mfa?.enabled ? 'badge-success' : 'badge-ghost'">{{ (m.mfa?.enabled ? 'mfa.on' : 'mfa.off') | t }}</span></div>
        <p class="text-xs opacity-70">{{ 'mfa.intro' | t }}</p>
        @if (mfaMsg()) { <div class="alert text-sm py-2" [class]="mfaOk() ? 'alert-success' : 'alert-error'">{{ mfaMsg() }}</div> }
        @if (codes().length) {
          <div class="alert alert-warning text-sm block">
            <div class="font-semibold mb-1">⚠️ {{ 'mfa.saveCodes' | t }}</div>
            <div class="grid grid-cols-1 min-[360px]:grid-cols-2 gap-1 mono my-2 break-all">@for (c of codes(); track c) { <span>{{ c }}</span> }</div>
            <div class="flex flex-wrap gap-2">
              <button class="btn btn-xs" (click)="copy(codes().join('\n'))">📋 {{ 'mfa.copy' | t }}</button>
              <button class="btn btn-xs" (click)="download()">⬇️ {{ 'mfa.download' | t }}</button>
              <button class="btn btn-xs btn-primary" (click)="closeCodes()">{{ 'mfa.savedCodes' | t }}</button>
            </div>
          </div>
        } @else if (!m.mfa?.enabled && !setup()) {
          <ol class="text-xs list-decimal ms-5 space-y-1 opacity-80"><li>{{ 'mfa.step1' | t }}</li><li>{{ 'mfa.step2' | t }}</li><li>{{ 'mfa.step3' | t }}</li></ol>
          <button class="btn btn-sm btn-primary w-fit" (click)="startMfa()">{{ 'mfa.enable' | t }}</button>
        } @else if (setup(); as x) {
          <div class="flex flex-col sm:flex-row gap-3 items-center sm:items-start">
            <img [src]="x.qr" alt="QR" class="w-44 h-44 max-w-full bg-white p-2 rounded shrink-0" />
            <div class="w-full min-w-0 space-y-2 text-sm">
              <p>{{ 'mfa.scan' | t }}</p>
              <p class="text-xs opacity-70">{{ 'mfa.manual' | t }}</p>
              <div class="mono text-xs break-all bg-base-200 rounded p-2 select-all">{{ x.secret }}</div>
            </div>
          </div>
          <form class="flex flex-wrap gap-2 items-center" (ngSubmit)="confirmMfa()">
            <input class="input input-bordered input-sm mono text-center tracking-widest w-full sm:w-36" name="mfacode" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code" [(ngModel)]="mcode" />
            <button class="btn btn-sm btn-primary" [disabled]="mcode.length !== 6">{{ 'mfa.activate' | t }}</button>
            <button type="button" class="btn btn-sm btn-ghost" (click)="setup.set(null)">{{ 'mfa.cancel' | t }}</button>
          </form>
        } @else {
          <p class="text-xs">{{ 'mfa.recoveryLeft' | t }}: <b>{{ m.mfa.recovery_left }}</b></p>
          <form class="grid gap-2 w-full max-w-sm min-w-0" (ngSubmit)="manageMfa('recovery')">
            <p class="text-xs opacity-70">{{ 'mfa.confirmBoth' | t }}</p>
            <input class="input input-bordered input-sm" type="password" name="mpw" autocomplete="current-password" [placeholder]="'acc.current' | t" [(ngModel)]="mpw" />
            <input class="input input-bordered input-sm mono" name="mcode2" autocomplete="one-time-code" [placeholder]="'mfa.codeOrRecovery' | t" [(ngModel)]="mcode" />
            <div class="flex flex-wrap gap-2">
              <button class="btn btn-sm" [disabled]="!mpw || !mcode">🔄 {{ 'mfa.newCodes' | t }}</button>
              <button type="button" class="btn btn-sm btn-outline btn-error" [disabled]="!mpw || !mcode" (click)="manageMfa('disable')">{{ 'mfa.disable' | t }}</button>
            </div>
          </form>
        }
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
  // ---- Verificación en dos pasos ----
  setup = signal<{ qr: string; secret: string } | null>(null); codes = signal<string[]>([]);
  mfaMsg = signal(''); mfaOk = signal(false); mcode = ''; mpw = '';
  private mfaFail(e: unknown) { const c = (e as ApiError).code; this.mfaOk.set(false); this.mfaMsg.set(this.i18n.t(c === 'invalid_password' ? 'acc.wrongCurrent' : c === 'bad_code' ? 'mfa.badCode' : c === 'mfa_expired' ? 'mfa.expired' : 'common.error')); }
  async startMfa() { this.mfaMsg.set(''); try { this.setup.set(await this.api.post('/api/portal/mfa/setup', {})); this.mcode = ''; } catch (e) { this.mfaFail(e); } }
  async confirmMfa() {
    this.mfaMsg.set('');
    try { const r = await this.api.post('/api/portal/mfa/enable', { code: this.mcode }); this.setup.set(null); this.codes.set(r.recovery_codes); this.mcode = ''; await this.s.load(); }
    catch (e) { this.mcode = ''; this.mfaFail(e); }
  }
  async manageMfa(what: 'disable' | 'recovery') {
    if (what === 'disable' && !confirm(this.i18n.t('mfa.disableConfirm'))) return;
    this.mfaMsg.set('');
    try {
      const r = await this.api.post(`/api/portal/mfa/${what}`, { password: this.mpw, code: this.mcode.trim() });
      this.mpw = this.mcode = '';
      if (what === 'recovery') this.codes.set(r.recovery_codes); else { this.mfaOk.set(true); this.mfaMsg.set(this.i18n.t('mfa.disabled')); }
      await this.s.load();
    } catch (e) { this.mfaFail(e); }
  }
  closeCodes() { if (confirm(this.i18n.t('mfa.savedConfirm'))) this.codes.set([]); }
  download() {
    const blob = new Blob([`${this.i18n.t('mfa.title')}\n\n${this.codes().join('\n')}\n`], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'codigos-recuperacion.txt'; a.click(); URL.revokeObjectURL(a.href);
  }
  async forget(d: any) {
    if (!confirm(this.i18n.t('acc.forgetAsk'))) return;
    try { const r = await this.api.delete(`/api/portal/devices/${d.id}`); if (r.current) return this.s.logout(); await this.s.load(); } catch { /* */ }
  }
  async logoutAll() { if (confirm(this.i18n.t('acc.logoutAllAsk'))) await this.s.logout(true); }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

// Mi cuenta (cualquier usuario del panel): cambiar la contraseña y la verificación en dos pasos (Google Authenticator).
@Component({
  selector: 'app-account',
  imports: [FormsModule, TPipe],
  template: `
    <h1 class="text-2xl mb-4">👤 {{ 'account.title' | t }}</h1>
    <div class="grid gap-4 lg:grid-cols-2">
      <div class="card bg-base-100 shadow min-w-0"><div class="card-body gap-3">
        <div class="font-semibold">🔑 {{ 'account.changePw' | t }}</div>
        <div class="text-sm opacity-70">{{ auth.user()?.email }}</div>
        <form class="grid gap-3" (ngSubmit)="changePw()">
          <label class="form-control"><span class="label-text">{{ 'account.currentPw' | t }}</span>
            <input class="input input-bordered" type="password" name="cur" [(ngModel)]="cur" autocomplete="current-password" required /></label>
          <label class="form-control"><span class="label-text">{{ 'account.newPw' | t }}</span>
            <input class="input input-bordered" type="password" name="p1" [(ngModel)]="p1" autocomplete="new-password" minlength="10" required /></label>
          <label class="form-control"><span class="label-text">{{ 'account.repeatPw' | t }}</span>
            <input class="input input-bordered" type="password" name="p2" [(ngModel)]="p2" autocomplete="new-password" required /></label>
          <p class="text-xs opacity-60">{{ 'account.pwRule' | t }}</p>
          @if (pwError()) { <div class="alert alert-error text-sm py-2">{{ pwError() }}</div> }
          <button class="btn btn-primary" type="submit">{{ 'account.savePw' | t }}</button>
        </form>
      </div></div>

      <div class="card bg-base-100 shadow min-w-0"><div class="card-body gap-3">
        <div class="flex items-center gap-2">
          <div class="font-semibold grow">🔐 {{ 'mfa.title' | t }}</div>
          <span class="badge" [class]="st()?.enabled ? 'badge-success' : 'badge-ghost'">{{ (st()?.enabled ? 'mfa.on' : 'mfa.off') | t }}</span>
        </div>
        <p class="text-sm opacity-70">{{ 'mfa.intro' | t }}</p>

        @if (codes().length) {
          <div class="alert alert-warning text-sm block">
            <div class="font-semibold mb-1">⚠️ {{ 'mfa.saveCodes' | t }}</div>
            <div class="grid grid-cols-1 min-[360px]:grid-cols-2 gap-1 font-mono my-2 break-all">@for (c of codes(); track c) { <span>{{ c }}</span> }</div>
            <div class="flex flex-wrap gap-2">
              <button class="btn btn-xs" (click)="act.copy(codes().join('\\n'))">📋 {{ 'common.copy' | t }}</button>
              <button class="btn btn-xs" (click)="download()">⬇️ {{ 'mfa.download' | t }}</button>
              <button class="btn btn-xs btn-primary" (click)="closeCodes()">{{ 'mfa.savedCodes' | t }}</button>
            </div>
          </div>
        } @else if (!st()?.enabled && !setup()) {
          <ol class="text-sm list-decimal ms-5 space-y-1 opacity-80">
            <li>{{ 'mfa.step1' | t }}</li><li>{{ 'mfa.step2' | t }}</li><li>{{ 'mfa.step3' | t }}</li>
          </ol>
          <button class="btn btn-primary" (click)="start()">{{ 'mfa.enable' | t }}</button>
        } @else if (setup(); as x) {
          <div class="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
            <img [src]="x.qr" alt="QR" class="w-48 h-48 max-w-full bg-white p-2 rounded shrink-0" />
            <div class="w-full min-w-0 space-y-2 text-sm">
              <p>{{ 'mfa.scan' | t }}</p>
              <p class="text-xs opacity-70">{{ 'mfa.manual' | t }}</p>
              <div class="join w-full"><input class="input input-bordered input-sm join-item flex-1 min-w-0 w-full font-mono text-xs" [value]="x.secret" readonly /><button class="btn btn-sm join-item" (click)="act.copy(x.secret)">{{ 'common.copy' | t }}</button></div>
            </div>
          </div>
          <form class="flex flex-wrap gap-2 items-end" (ngSubmit)="confirm()">
            <label class="form-control w-full sm:w-auto"><span class="label-text text-xs">{{ 'mfa.codeAsk' | t }}</span>
              <input class="input input-bordered font-mono text-center tracking-widest w-full sm:w-40" name="code" [(ngModel)]="code" inputmode="numeric" maxlength="7" placeholder="000000" autocomplete="one-time-code" required /></label>
            <button class="btn btn-primary" type="submit">{{ 'mfa.activate' | t }}</button>
            <button class="btn btn-ghost" type="button" (click)="setup.set(null)">{{ 'common.cancel' | t }}</button>
          </form>
        } @else {
          <div class="text-sm">{{ 'mfa.recoveryLeft' | t }}: <b>{{ st()?.recovery_left }}</b></div>
          <form class="grid gap-2" (ngSubmit)="manage('recovery')">
            <p class="text-xs opacity-70">{{ 'mfa.confirmBoth' | t }}</p>
            <input class="input input-bordered input-sm" type="password" name="mpw" [(ngModel)]="mpw" [placeholder]="'account.currentPw' | t" autocomplete="current-password" required />
            <input class="input input-bordered input-sm font-mono" name="mcode" [(ngModel)]="mcode" [placeholder]="'mfa.codeOrRecovery' | t" autocomplete="one-time-code" required />
            <div class="flex flex-wrap gap-2">
              <button class="btn btn-sm" type="submit">🔄 {{ 'mfa.newCodes' | t }}</button>
              <button class="btn btn-sm btn-error btn-outline" type="button" (click)="manage('disable')">{{ 'mfa.disable' | t }}</button>
            </div>
          </form>
        }
      </div></div>
    </div>`,
})
export class Account implements OnInit {
  private api = inject(Api); act = inject(Act); auth = inject(Auth); private i18n = inject(I18n);
  st = signal<{ enabled: boolean; recovery_left: number } | null>(null);
  setup = signal<{ qr: string; secret: string } | null>(null);
  codes = signal<string[]>([]);
  pwError = signal('');
  cur = ''; p1 = ''; p2 = ''; code = ''; mpw = ''; mcode = '';

  async ngOnInit() { await this.load(); }
  async load() { const r: any = await this.act.run(() => this.api.get('/api/auth/mfa')); if (r) this.st.set(r); }
  async changePw() {
    this.pwError.set('');
    if (this.p1.length < 10) { this.pwError.set(this.i18n.t('account.pwRule')); return; }
    if (this.p1 !== this.p2) { this.pwError.set(this.i18n.t('account.pwMismatch')); return; }
    try { await this.api.post('/api/auth/password', { current: this.cur, password: this.p1 }); this.cur = this.p1 = this.p2 = ''; this.act.run(async () => 0, 'account.pwChanged'); }
    catch (e: any) { this.pwError.set(e.body?.error === 'invalid_password' ? this.i18n.t('account.badCurrent') : e.message || this.i18n.t('common.error')); }
  }
  async start() { const r: any = await this.act.run(() => this.api.post('/api/auth/mfa/setup')); if (r) { this.setup.set(r); this.code = ''; } }
  async confirm() {
    try { const r: any = await this.api.post('/api/auth/mfa/enable', { code: this.code.trim() }); this.setup.set(null); this.codes.set(r.recovery_codes); this.auth.setMfa(true); await this.load(); }
    catch (e: any) { this.act.run(async () => { throw new Error(this.i18n.t(e.body?.error === 'mfa_expired' ? 'mfa.expired' : 'mfa.badCode')); }); this.code = ''; }
  }
  async manage(what: 'disable' | 'recovery') {
    if (what === 'disable' && !confirm(this.i18n.t('mfa.disableConfirm'))) return;
    try {
      const r: any = await this.api.post(`/api/auth/mfa/${what}`, { password: this.mpw, code: this.mcode.trim() });
      this.mpw = this.mcode = '';
      if (what === 'recovery') this.codes.set(r.recovery_codes); else { this.auth.setMfa(false); this.act.run(async () => 0, 'mfa.disabled'); }
      await this.load();
    } catch (e: any) {
      const k = e.body?.error === 'invalid_password' ? 'account.badCurrent' : e.body?.error === 'bad_code' ? 'mfa.badCode' : '';
      this.act.run(async () => { throw new Error(k ? this.i18n.t(k) : e.message); });
    }
  }
  closeCodes() { if (confirm(this.i18n.t('mfa.savedConfirm'))) this.codes.set([]); }
  download() {
    const blob = new Blob([`${this.i18n.t('mfa.title')} — ${this.auth.user()?.email}\n\n${this.codes().join('\n')}\n`], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'codigos-recuperacion.txt'; a.click(); URL.revokeObjectURL(a.href);
  }
}

import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { Session, safeNext } from '../core/session';
import { I18n, LangPicker, TPipe } from '../core/i18n';
import { Resend, resendError, waitUntil } from '../core/resend';

// Entrar: 1) correo / teléfono / @usuario / ID de Telegram + contraseña; 2) en un dispositivo nuevo, el código (Telegram o correo).
@Component({
  selector: 'p-login',
  imports: [FormsModule, TPipe, LangPicker, RouterLink, Resend],
  template: `
    <div class="min-h-screen flex flex-col items-center justify-center p-4 hero-bg">
      <div class="w-full max-w-sm">
        <div class="flex justify-end mb-2"><p-lang class="text-white" /></div>
        <div class="card bg-base-100 shadow-2xl"><div class="card-body gap-3">
          <div class="text-center">
            @if (s.info().logo_url) { <img [src]="s.info().logo_url" alt="" class="h-14 mx-auto object-contain" /> } @else { <div class="text-3xl">🔐</div> }
            <h1 class="text-2xl font-bold">{{ s.info().brand || ('app.title' | t) }}</h1>
            @if (s.info().slogan) { <p class="text-sm opacity-80">{{ s.info().slogan }}</p> }
            <p class="text-sm opacity-70">{{ 'login.subtitle' | t }}</p>
          </div>
          @if (closed && !error()) { <div role="status" class="alert alert-info text-sm py-2">{{ 'login.closed' | t }}</div> }
          @if (error()) { <div role="alert" class="alert alert-error text-sm py-2">{{ error() }}</div> }

          @if (step() === 'pw') {
            <form class="grid gap-3" (ngSubmit)="submit()" autocomplete="on">
              <label class="form-control"><span class="label-text">{{ 'login.user' | t }}</span>
                <input class="input input-bordered" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="254"
                       [placeholder]="'login.userPh' | t" [(ngModel)]="login" /></label>
              <label class="form-control"><span class="label-text">{{ 'login.password' | t }}</span>
                <div class="join w-full">
                  <input class="input input-bordered join-item grow" name="password" autocomplete="current-password" required maxlength="200"
                         [type]="show() ? 'text' : 'password'" [(ngModel)]="password" />
                  <button type="button" class="btn join-item" [attr.aria-label]="'login.show' | t" (click)="show.set(!show())">{{ show() ? '🙈' : '👁' }}</button>
                </div></label>
              <button class="btn btn-primary" [disabled]="busy() || !login.trim() || !password">{{ busy() ? '…' : ('login.enter' | t) }}</button>
            </form>
            @if (s.info().signup?.email) { <a class="link link-hover text-sm text-center" routerLink="/recuperar">{{ 'login.forgot' | t }}</a> }
            @else { <div class="text-xs opacity-70 text-center">{{ 'login.noPassword' | t }}</div> }
            @if (s.info().signup?.email || s.info().signup?.telegram) {
              <div class="divider text-xs my-0">{{ 'login.noAccount' | t }}</div>
              <a class="btn btn-outline btn-sm" routerLink="/registro" [queryParams]="next() !== '/' ? { next: next() } : {}">{{ 'login.signup' | t }}</a>
            } @else if (s.info().bot_url) { <a class="btn btn-outline btn-sm" [href]="s.info().bot_url" target="_blank" rel="noopener">{{ 'login.openBot' | t }}</a> }
          } @else if (step() === 'mfa') {
            <form class="grid gap-3" (ngSubmit)="verifyMfa()">
              <div class="text-center text-4xl">🔐</div>
              <p class="text-sm">{{ (recovery() ? 'mfa.recoveryAsk' : 'mfa.codeAsk') | t }}</p>
              @if (recovery()) {
                <input class="input input-bordered text-center text-lg tracking-widest mono" name="rcode" autocomplete="off" maxlength="9" placeholder="xxxx-xxxx" required [(ngModel)]="code" />
              } @else {
                <input class="input input-bordered text-center text-xl sm:text-2xl tracking-[0.3em] sm:tracking-[0.5em] w-full min-w-0 mono" name="mcode" inputmode="numeric" autocomplete="one-time-code"
                       maxlength="6" pattern="[0-9]{6}" placeholder="000000" required [(ngModel)]="code" (ngModelChange)="code = onlyDigits($event)" />
              }
              <button class="btn btn-primary" [disabled]="busy() || (!recovery() && code.length !== 6)">{{ busy() ? '…' : ('login.verify' | t) }}</button>
              <button type="button" class="btn btn-link btn-sm" (click)="recovery.set(!recovery()); code = ''">{{ (recovery() ? 'mfa.useApp' : 'mfa.useRecovery') | t }}</button>
              <button type="button" class="btn btn-ghost btn-sm" (click)="back()">{{ 'login.back' | t }}</button>
            </form>
          } @else {
            <form class="grid gap-3" (ngSubmit)="verify()">
              <p class="text-sm">{{ 'login.codeSent' | t }} <b>{{ sentTo() }}</b>. {{ 'login.codeTtl' | t }}</p>
              @if (note()) { <div role="status" class="alert alert-success text-sm py-2">{{ note() }}</div> }
              <input class="input input-bordered text-center text-xl sm:text-2xl tracking-[0.3em] sm:tracking-[0.5em] w-full min-w-0 mono" name="code" inputmode="numeric" autocomplete="one-time-code"
                     maxlength="6" pattern="[0-9]{6}" required [(ngModel)]="code" (ngModelChange)="code = onlyDigits($event)" />
              <button class="btn btn-primary" [disabled]="busy() || code.length !== 6">{{ busy() ? '…' : ('login.verify' | t) }}</button>
              <p-resend [until]="until" [busy]="busy()" (go)="resend()" />
              <button type="button" class="btn btn-ghost btn-sm" (click)="back()">{{ 'login.back' | t }}</button>
            </form>
          }
        </div></div>
        <p class="text-center text-xs text-white/70 mt-4">{{ 'login.safety' | t }}</p>
      </div>
    </div>`,
})
export class Login implements OnInit, OnDestroy {
  private api = inject(Api); private router = inject(Router); private i18n = inject(I18n);
  s = inject(Session);
  step = signal<'pw' | 'code' | 'mfa'>('pw'); recovery = signal(false); private ticket = ''; busy = signal(false); error = signal(''); show = signal(false); sentTo = signal('');
  login = ''; password = ''; code = ''; private challenge = '';
  onlyDigits = (v: string) => String(v || '').replace(/\D/g, '').slice(0, 6);

  closed = false;
  ngOnInit() { this.s.loadInfo(); this.closed = this.route.snapshot.queryParamMap.get('cerrada') === '1'; }
  ngOnDestroy() { this.password = ''; }
  private fail(e: unknown) {
    const x = e as ApiError;
    const map: Record<string, string> = { invalid_credentials: 'login.invalid', blocked: 'login.blocked', rate_limited: 'common.rateLimited', code_expired: 'login.codeExpired', csrf: 'common.error' };
    if (x?.code === 'locked') { const t = x.body?.until ? new Date(x.body.until).toLocaleTimeString(this.i18n.lang(), { hour: '2-digit', minute: '2-digit' }) : ''; this.error.set(this.i18n.t('login.locked').replace('{time}', t)); return; }
    if (x?.code === 'bad_code') { this.error.set(this.i18n.t('login.badCode').replace('{n}', String(x.body?.left ?? 0))); return; }
    this.error.set(this.i18n.t(map[x?.code] || 'common.error'));
    if (x?.code === 'ticket_expired') { this.back(); this.error.set(this.i18n.t('mfa.expired')); return; }
    if (x?.code === 'code_expired') this.back();
  }
  async submit() {
    this.busy.set(true); this.error.set('');
    try {
      const r = await this.api.post('/api/portal/login', { login: this.login.trim(), password: this.password });
      if (r.ok) return this.done();
      if (r.mfa) { this.ticket = r.ticket; this.code = ''; this.recovery.set(false); this.step.set('mfa'); return; } // verificación en dos pasos
      this.challenge = r.challenge; this.sentTo.set(r.sent_to); this.code = ''; this.until = waitUntil(r.wait_s); this.step.set('code');
    } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async verify() {
    this.busy.set(true); this.error.set('');
    try { await this.api.post('/api/portal/verify', { challenge: this.challenge, code: this.code }); await this.done(); }
    catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async verifyMfa() {
    this.busy.set(true); this.error.set('');
    try { await this.api.post('/api/portal/login/mfa', { ticket: this.ticket, code: this.code.trim() }); this.ticket = ''; await this.done(); }
    catch (e) { this.code = ''; this.fail(e); } finally { this.busy.set(false); }
  }
  back() { this.note.set(''); this.step.set('pw'); this.code = ''; this.challenge = ''; this.ticket = ''; }
  // «Reenviar código»: uno nuevo por los mismos canales (el anterior deja de valer).
  until = 0;
  async resend() {
    this.busy.set(true); this.error.set('');
    try { const r = await this.api.post('/api/portal/login/resend', { challenge: this.challenge }); this.code = ''; this.until = waitUntil(r.wait_s); this.note.set(this.i18n.t('rs.sent')); }
    catch (e: any) { const m = resendError(e, (k) => this.i18n.t(k)); if (m) { this.error.set(m); this.until = waitUntil(e.body?.wait_s); } else this.fail(e); }
    finally { this.busy.set(false); }
  }
  note = signal('');
  next = () => safeNext(this.route.snapshot.queryParamMap.get('next'));
  private route = inject(ActivatedRoute);
  private async done() { this.password = ''; try { sessionStorage.removeItem('cvpn_mfa_snooze'); /* al entrar, vuelve el aviso de 2FA */ } catch { /* */ } await this.s.load(); this.router.navigateByUrl(this.s.me()?.must_change ? '/clave' : this.next()); }
}

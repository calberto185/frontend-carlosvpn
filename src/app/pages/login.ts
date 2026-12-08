import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { BrandInfo } from '../core/brand';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

type Step = 'pw' | 'code' | 'forgot' | 'sent';

// Entrada al panel: contraseña → (si tiene verificación en dos pasos) código de Google Authenticator.
// "¿Olvidaste tu contraseña?" envía un enlace al correo (vale 30 min).
@Component({
  selector: 'app-login',
  imports: [FormsModule, TPipe],
  template: `
    <div class="min-h-screen grid place-items-center bg-base-200 p-4">
      <div class="card bg-base-100 shadow-xl w-full max-w-md"><div class="card-body gap-3">
        <div class="flex items-center gap-2">
          @if (brand.b().logo_url) { <img [src]="brand.b().logo_url" alt="" class="h-9 max-w-14 object-contain" /> }
          <h1 class="text-2xl text-primary grow">{{ brand.b().name || ('app.name' | t) }}</h1>
          <select class="select select-bordered select-sm" [value]="i18n.lang()" (change)="i18n.set($any($event.target).value)" [attr.aria-label]="'common.language' | t">
            @for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }
          </select>
        </div>
        <p class="opacity-70">{{ 'app.admin' | t }}</p>
        @if (error()) { <div class="alert alert-error text-sm" role="alert">{{ error() }}</div> }

        @switch (step()) {
          @case ('pw') {
            <form class="grid gap-3" (ngSubmit)="submit()">
              <label class="form-control"><span class="label-text mb-1">{{ 'login.email' | t }}</span>
                <input class="input input-bordered" type="email" name="email" [(ngModel)]="email" autocomplete="username" required autofocus /></label>
              <label class="form-control"><span class="label-text mb-1">{{ 'login.password' | t }}</span>
                <input class="input input-bordered" type="password" name="password" [(ngModel)]="password" autocomplete="current-password" required /></label>
              <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ 'login.submit' | t }}</button>
              <button class="btn btn-link btn-sm" type="button" (click)="go('forgot')">{{ 'login.forgot' | t }}</button>
            </form>
          }
          @case ('code') {
            <form class="grid gap-3" (ngSubmit)="sendCode()">
              <div class="text-center text-4xl">🔐</div>
              <p class="text-sm">{{ (useRecovery() ? 'mfa.recoveryAsk' : 'mfa.codeAsk') | t }}</p>
              @if (useRecovery()) {
                <input class="input input-bordered font-mono text-center text-lg tracking-widest" name="code" [(ngModel)]="code" placeholder="xxxx-xxxx" maxlength="9" autocomplete="off" required autofocus />
              } @else {
                <input class="input input-bordered font-mono text-center text-xl sm:text-2xl tracking-[0.3em] sm:tracking-[0.5em] w-full min-w-0" name="code" [(ngModel)]="code" inputmode="numeric" pattern="[0-9 ]*" maxlength="7" placeholder="000000" autocomplete="one-time-code" required autofocus />
              }
              <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ 'mfa.verify' | t }}</button>
              <button class="btn btn-link btn-sm" type="button" (click)="useRecovery.set(!useRecovery()); code = ''">{{ (useRecovery() ? 'mfa.useApp' : 'mfa.useRecovery') | t }}</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="go('pw')">← {{ 'common.back' | t }}</button>
            </form>
          }
          @case ('forgot') {
            <form class="grid gap-3" (ngSubmit)="forgot()">
              <p class="text-sm">{{ 'login.forgotHelp' | t }}</p>
              <label class="form-control"><span class="label-text mb-1">{{ 'login.email' | t }}</span>
                <input class="input input-bordered" type="email" name="femail" [(ngModel)]="email" autocomplete="username" required autofocus /></label>
              <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ 'login.sendLink' | t }}</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="go('pw')">← {{ 'common.back' | t }}</button>
            </form>
          }
          @case ('sent') {
            <div class="alert alert-success text-sm">📧 {{ 'login.linkSent' | t }}</div>
            <p class="text-xs opacity-70">{{ 'login.linkSentHelp' | t }}</p>
            <button class="btn btn-ghost btn-sm" type="button" (click)="go('pw')">← {{ 'common.back' | t }}</button>
          }
        }
      </div></div>
    </div>`,
})
export class Login {
  private auth = inject(Auth);
  private api = inject(Api);
  private router = inject(Router);
  i18n = inject(I18n);
  brand = inject(BrandInfo);
  langs = LANGS;
  email = ''; password = ''; code = '';
  step = signal<Step>('pw'); useRecovery = signal(false);
  busy = signal(false); error = signal('');
  private ticket = '';

  go(s: Step) { this.step.set(s); this.error.set(''); this.code = ''; this.useRecovery.set(false); }
  async submit() {
    this.busy.set(true); this.error.set('');
    try {
      const ticket = await this.auth.login(this.email.trim(), this.password);
      this.password = '';
      if (ticket) { this.ticket = ticket; this.go('code'); return; }
      await this.router.navigateByUrl('/');
    } catch (e: any) { this.error.set(e.message || this.i18n.t('common.error')); }
    finally { this.busy.set(false); }
  }
  async sendCode() {
    this.busy.set(true); this.error.set('');
    try { await this.auth.loginCode(this.ticket, this.code.trim()); this.code = ''; await this.router.navigateByUrl('/'); }
    catch (e: any) {
      if (e.status === 410) { this.go('pw'); this.error.set(this.i18n.t('mfa.expired')); }
      else { this.error.set(this.i18n.t('mfa.badCode') + (e.body?.left != null ? ` (${this.i18n.t('mfa.left')}: ${e.body.left})` : '')); this.code = ''; }
    } finally { this.busy.set(false); }
  }
  async forgot() {
    this.busy.set(true); this.error.set('');
    try { await this.api.post('/api/auth/forgot', { email: this.email.trim() }); this.step.set('sent'); }
    catch (e: any) { this.error.set(e.status === 429 ? this.i18n.t('login.tooMany') : e.message || this.i18n.t('common.error')); }
    finally { this.busy.set(false); }
  }
}

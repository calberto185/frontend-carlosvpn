import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { BrandInfo } from '../core/brand';
import { I18n, TPipe } from '../i18n/i18n';

// Nueva contraseña con el enlace del correo (/reset?token=…). El enlace vale 30 min y una sola vez.
@Component({
  selector: 'app-reset',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <div class="min-h-screen grid place-items-center bg-base-200 p-4">
      <div class="card bg-base-100 shadow-xl w-full max-w-md"><div class="card-body gap-3">
        <div class="flex items-center gap-2">
          @if (brand.b().logo_url) { <img [src]="brand.b().logo_url" alt="" class="h-9 max-w-14 object-contain" /> }
          <h1 class="text-2xl text-primary">{{ brand.b().name || ('app.name' | t) }}</h1>
        </div>
        <h2 class="font-semibold">🔑 {{ 'reset.title' | t }}</h2>
        @if (state() === 'loading') { <span class="loading loading-dots"></span> }
        @if (state() === 'invalid') {
          <div class="alert alert-warning text-sm">{{ 'reset.invalid' | t }}</div>
          <a class="btn btn-primary" routerLink="/login">{{ 'reset.toLogin' | t }}</a>
        }
        @if (state() === 'form') {
          <p class="text-sm opacity-70">{{ 'reset.for' | t }} <b>{{ email() }}</b></p>
          @if (error()) { <div class="alert alert-error text-sm">{{ error() }}</div> }
          <form class="grid gap-3" (ngSubmit)="save()">
            <label class="form-control"><span class="label-text mb-1">{{ 'account.newPw' | t }}</span>
              <input class="input input-bordered" type="password" name="p1" [(ngModel)]="p1" autocomplete="new-password" minlength="10" required autofocus /></label>
            <label class="form-control"><span class="label-text mb-1">{{ 'account.repeatPw' | t }}</span>
              <input class="input input-bordered" type="password" name="p2" [(ngModel)]="p2" autocomplete="new-password" required /></label>
            <p class="text-xs opacity-60">{{ 'account.pwRule' | t }}</p>
            @if (mfa()) { <p class="text-xs opacity-70">🔐 {{ 'reset.mfaKept' | t }}</p> }
            <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ 'reset.save' | t }}</button>
          </form>
        }
        @if (state() === 'done') {
          <div class="alert alert-success text-sm">✅ {{ 'reset.done' | t }}</div>
          <a class="btn btn-primary" routerLink="/login">{{ 'reset.toLogin' | t }}</a>
        }
      </div></div>
    </div>`,
})
export class Reset implements OnInit {
  private api = inject(Api); private route = inject(ActivatedRoute); private router = inject(Router);
  i18n = inject(I18n); brand = inject(BrandInfo);
  state = signal<'loading' | 'invalid' | 'form' | 'done'>('loading');
  email = signal(''); mfa = signal(false); busy = signal(false); error = signal('');
  p1 = ''; p2 = '';
  private token = '';
  async ngOnInit() {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    history.replaceState(null, '', '/reset'); // el enlace no queda en el historial ni en la barra
    try { const r: any = await this.api.get(`/api/auth/reset/${encodeURIComponent(this.token)}`); this.email.set(r.email); this.mfa.set(!!r.mfa); this.state.set('form'); }
    catch { this.state.set('invalid'); }
  }
  async save() {
    this.error.set('');
    if (this.p1.length < 10) { this.error.set(this.i18n.t('account.pwRule')); return; }
    if (this.p1 !== this.p2) { this.error.set(this.i18n.t('account.pwMismatch')); return; }
    this.busy.set(true);
    try { await this.api.post('/api/auth/reset', { token: this.token, password: this.p1 }); this.p1 = this.p2 = ''; this.state.set('done'); }
    catch (e: any) { if (e.status === 404) this.state.set('invalid'); else this.error.set(e.message || this.i18n.t('common.error')); }
    finally { this.busy.set(false); }
  }
}

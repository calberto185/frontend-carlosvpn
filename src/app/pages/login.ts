import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../core/auth';
import { BrandInfo } from '../core/brand';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

@Component({
  selector: 'app-login',
  imports: [FormsModule, TPipe],
  template: `
    <div class="min-h-screen grid place-items-center bg-base-200 p-4">
      <form class="card bg-base-100 shadow-xl w-full max-w-md" (ngSubmit)="submit()">
        <div class="card-body gap-3">
          <div class="flex items-center gap-2">
            @if (brand.b().logo_url) { <img [src]="brand.b().logo_url" alt="" class="h-9 max-w-14 object-contain" /> }
            <h1 class="text-2xl text-primary grow">{{ brand.b().name || ('app.name' | t) }}</h1>
            <select class="select select-bordered select-sm" [value]="i18n.lang()" (change)="i18n.set($any($event.target).value)" [attr.aria-label]="'common.language' | t">
              @for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }
            </select>
          </div>
          <p class="opacity-70">{{ 'app.admin' | t }}</p>
          <label class="form-control"><span class="label-text mb-1">{{ 'login.email' | t }}</span>
            <input class="input input-bordered" type="email" name="email" [(ngModel)]="email" autocomplete="username" required autofocus /></label>
          <label class="form-control"><span class="label-text mb-1">{{ 'login.password' | t }}</span>
            <input class="input input-bordered" type="password" name="password" [(ngModel)]="password" autocomplete="current-password" required /></label>
          @if (error()) { <div class="alert alert-error text-sm" role="alert">{{ error() }}</div> }
          <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ 'login.submit' | t }}</button>
        </div>
      </form>
    </div>`,
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);
  i18n = inject(I18n);
  brand = inject(BrandInfo);
  langs = LANGS;
  email = ''; password = '';
  busy = signal(false); error = signal('');
  async submit() {
    this.busy.set(true); this.error.set('');
    try { await this.auth.login(this.email.trim(), this.password); this.password = ''; await this.router.navigateByUrl('/'); }
    catch (e: any) { this.error.set(e.message || this.i18n.t('common.error')); }
    finally { this.busy.set(false); }
  }
}

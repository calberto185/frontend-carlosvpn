import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { Session, safeNext } from '../core/session';
import { I18n, LANGS, LangPicker, TPipe } from '../core/i18n';
import { Resend, resendError, waitUntil } from '../core/resend';

// Registro (/registro) y «Olvidé mi contraseña» (/recuperar): datos + contraseña → código al correo → dentro.
// La cuenta solo existe cuando el cliente confirma el código (el correo es suyo). También: registrarse con el bot de Telegram.
@Component({
  selector: 'p-signup',
  imports: [FormsModule, TPipe, LangPicker, RouterLink, Resend],
  template: `
    <div class="min-h-screen flex flex-col items-center justify-center p-4 hero-bg">
      <div class="w-full max-w-sm">
        <div class="flex justify-end mb-2"><p-lang class="text-white" /></div>
        <div class="card bg-base-100 shadow-2xl"><div class="card-body gap-3">
          <div class="text-center">
            <div class="text-3xl">{{ recover ? '🔑' : '✨' }}</div>
            <h1 class="text-2xl font-bold">{{ (recover ? 'su.recoverTitle' : 'su.title') | t }}</h1>
            <p class="text-sm opacity-70">{{ (recover ? 'su.recoverSubtitle' : 'su.subtitle') | t }}</p>
          </div>
          @if (error()) { <div role="alert" class="alert alert-error text-sm py-2">{{ error() }}</div> }

          @if (step() === 'form') {
            @if (s.info().signup?.email) {
              <form class="grid gap-3" (ngSubmit)="submit()" autocomplete="on">
                @if (!recover) {
                  <label class="form-control"><span class="label-text">{{ 'su.name' | t }}</span>
                    <input class="input input-bordered" name="name" autocomplete="name" required minlength="2" maxlength="80" [(ngModel)]="f.name" /></label>
                }
                <label class="form-control"><span class="label-text">{{ 'su.email' | t }}</span>
                  <input class="input input-bordered" name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" required maxlength="254" [(ngModel)]="f.email" /></label>
                @if (!recover) {
                  <div class="grid grid-cols-2 gap-2">
                    <label class="form-control"><span class="label-text">{{ 'su.country' | t }}</span>
                      <select class="select select-bordered" name="country" required [(ngModel)]="f.country"><option value="" disabled>—</option>
                        @for (c of countries(); track c.code) { <option [value]="c.code">{{ c.name }}</option> }</select></label>
                    <label class="form-control"><span class="label-text">{{ 'su.lang' | t }}</span>
                      <select class="select select-bordered" name="lang" [(ngModel)]="f.lang">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
                  </div>
                }
                <label class="form-control"><span class="label-text">{{ (recover ? 'su.newPassword' : 'su.password') | t }}</span>
                  <input class="input input-bordered" name="password" autocomplete="new-password" required minlength="10" maxlength="200" [type]="show() ? 'text' : 'password'" [(ngModel)]="f.password" /></label>
                <label class="form-control"><span class="label-text">{{ 'act.repeat' | t }}</span>
                  <input class="input input-bordered" name="password2" autocomplete="new-password" required maxlength="200" [type]="show() ? 'text' : 'password'" [(ngModel)]="f.password2" /></label>
                <label class="flex gap-2 items-center text-xs"><input type="checkbox" class="checkbox checkbox-xs" [checked]="show()" (change)="show.set(!show())" /> {{ 'act.show' | t }}</label>
                <p class="text-xs opacity-70">{{ 'act.rules' | t }}</p>
                <!-- Trampa para robots: invisible para personas -->
                <input class="hidden" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" [(ngModel)]="f.website" />
                @if (!recover) {
                  <label class="flex gap-2 items-start text-xs"><input type="checkbox" class="checkbox checkbox-sm checkbox-primary" name="terms" [(ngModel)]="f.terms" required />
                    <span>{{ 'su.terms' | t }} <a class="link" routerLink="/legal/terms" target="_blank">{{ 'legal.terms' | t }}</a> · <a class="link" routerLink="/legal/privacy" target="_blank">{{ 'legal.privacy' | t }}</a></span></label>
                  <label class="flex gap-2 items-start text-xs"><input type="checkbox" class="checkbox checkbox-sm" name="marketing" [(ngModel)]="f.marketing" /><span>{{ 'su.marketing' | t }}</span></label>
                }
                <button class="btn btn-primary" [disabled]="busy() || (!recover && !f.terms)">{{ busy() ? '…' : ((recover ? 'su.sendCode' : 'su.create') | t) }}</button>
              </form>
            } @else if (s.info().bot_url) {
              <div class="alert text-sm">{{ 'su.unavailable' | t }}</div>
            }
            @if (!recover && s.info().signup?.telegram) {
              @if (s.info().signup?.email) { <div class="divider text-xs my-0">{{ 'su.or' | t }}</div> }
              <a class="btn btn-outline" [href]="s.info().bot_url + '?start=web'" target="_blank" rel="noopener">✈️ {{ 'su.withTelegram' | t }}</a>
            }
            <a class="btn btn-ghost btn-sm" routerLink="/entrar" [queryParams]="route.snapshot.queryParamMap.get('next') ? { next: route.snapshot.queryParamMap.get('next') } : {}">{{ 'su.haveAccount' | t }}</a>
          } @else {
            <form class="grid gap-3" (ngSubmit)="verify()">
              <p class="text-sm">{{ 'su.codeSent' | t }} <b>{{ sentTo() }}</b>. {{ 'su.codeTtl' | t }}</p>
              @if (note()) { <div role="status" class="alert alert-success text-sm py-2">{{ note() }}</div> }
              <input class="input input-bordered text-center text-2xl tracking-[0.5em] mono" name="code" inputmode="numeric" autocomplete="one-time-code"
                     maxlength="6" pattern="[0-9]{6}" required [(ngModel)]="code" (ngModelChange)="code = onlyDigits($event)" />
              <button class="btn btn-primary" [disabled]="busy() || code.length !== 6">{{ busy() ? '…' : ('su.confirm' | t) }}</button>
              <p-resend [until]="until" [busy]="busy()" (go)="resend()" />
              <button type="button" class="btn btn-link btn-sm" (click)="back()">✏️ {{ 'rs.changeEmail' | t }}</button>
            </form>
          }
        </div></div>
        <p class="text-center text-xs text-white/70 mt-4">{{ 'login.safety' | t }}</p>
      </div>
    </div>`,
})
export class Signup implements OnInit {
  private api = inject(Api); private router = inject(Router); route = inject(ActivatedRoute); i18n = inject(I18n);
  s = inject(Session);
  langs = LANGS;
  recover = false;
  step = signal<'form' | 'code'>('form'); busy = signal(false); error = signal(''); show = signal(false); sentTo = signal('');
  countries = signal<{ code: string; name: string }[]>([]);
  f = { name: '', email: '', country: '', lang: '', password: '', password2: '', website: '', terms: false, marketing: false };
  code = ''; private id = '';
  onlyDigits = (v: string) => String(v || '').replace(/\D/g, '').slice(0, 6);

  async ngOnInit() {
    this.recover = !!this.route.snapshot.data['recover'];
    this.f.lang = this.i18n.lang();
    await this.s.loadInfo();
    if (!this.recover && this.s.info().signup?.email) { try { this.countries.set((await this.api.get('/api/portal/countries')).countries); } catch { /* se verá vacío */ } }
  }
  private fail(e: unknown) {
    const x = e as ApiError;
    if (x?.code === 'bad_code') { this.error.set(this.i18n.t('login.badCode').replace('{n}', String(x.body?.left ?? 0))); return; }
    if (x?.code === 'invalid') { this.error.set(this.i18n.t(({ name: 'su.errName', email: 'su.errEmail', country: 'su.errCountry' } as Record<string, string>)[x.body?.field] || 'act.weak')); return; }
    const rs = resendError(x, (k) => this.i18n.t(k)); if (rs) { this.error.set(rs); return; }
    const map: Record<string, string> = { rate_limited: 'common.rateLimited', code_expired: 'login.codeExpired', blocked: 'login.blocked', no_account: 'su.noAccount', signup_unavailable: 'su.unavailable' };
    this.error.set(this.i18n.t(map[x?.code] || 'common.error'));
    if (x?.code === 'code_expired' || x?.code === 'no_account') this.back();
  }
  async submit() {
    this.error.set('');
    if (this.f.password !== this.f.password2) { this.error.set(this.i18n.t('su.mismatch')); return; }
    this.busy.set(true);
    try {
      const body = this.recover ? { recover: true, email: this.f.email.trim(), password: this.f.password, website: this.f.website }
        : { name: this.f.name.trim(), email: this.f.email.trim(), country: this.f.country, lang: this.f.lang, password: this.f.password, website: this.f.website, terms: this.f.terms, marketing: this.f.marketing };
      const r = await this.api.post('/api/portal/signup', body);
      this.id = r.signup; this.sentTo.set(r.sent_to); this.code = ''; this.until = waitUntil(r.wait_s); this.note.set(''); this.step.set('code');
    } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async verify() {
    this.busy.set(true); this.error.set('');
    try {
      let ref = ''; try { ref = localStorage.getItem('cvpn_ref') || ''; } catch { /* */ }
      await this.api.post('/api/portal/signup/verify', { signup: this.id, code: this.code, ref: ref || undefined });
      try { localStorage.removeItem('cvpn_ref'); } catch { /* */ }
      this.f.password = this.f.password2 = '';
      if (!this.recover) this.i18n.set(this.f.lang);
      await this.s.load(); this.router.navigateByUrl(safeNext(this.route.snapshot.queryParamMap.get('next')));
    } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  back() { this.step.set('form'); this.code = ''; this.id = ''; this.note.set(''); } // «Cambiar correo»: vuelve al formulario con los datos puestos
  // «Reenviar código»: uno nuevo al mismo correo (el anterior deja de valer).
  until = 0; note = signal('');
  async resend() {
    this.busy.set(true); this.error.set('');
    try { const r = await this.api.post('/api/portal/signup/resend', { signup: this.id }); this.id = r.signup; this.code = ''; this.until = waitUntil(r.wait_s); this.note.set(this.i18n.t('rs.sent')); }
    catch (e: any) { if (resendError(e, (k) => this.i18n.t(k))) this.until = waitUntil(e.body?.wait_s); this.fail(e); }
    finally { this.busy.set(false); }
  }
}

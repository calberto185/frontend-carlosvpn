import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { Session } from '../core/session';
import { I18n, LangPicker, TPipe } from '../core/i18n';

// Crear o cambiar la contraseña con el enlace de un solo uso que da el bot («🔐 Acceso web»).
// El código va después de # (no llega a los registros del servidor) y se borra de la barra de direcciones al leerlo.
@Component({
  selector: 'p-activate',
  imports: [FormsModule, RouterLink, TPipe, LangPicker],
  template: `
    <div class="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#2a2060] via-[#3b2f7a] to-[#5a4bb0]">
      <div class="w-full max-w-sm">
        <div class="flex justify-end mb-2"><p-lang class="text-white" /></div>
        <div class="card bg-base-100 shadow-2xl"><div class="card-body gap-3">
          @switch (state()) {
            @case ('loading') { <div class="skeleton h-40 w-full"></div> }
            @case ('invalid') {
              <div class="text-center text-3xl">⌛</div>
              <h1 class="text-xl font-bold text-center">{{ 'act.invalidTitle' | t }}</h1>
              <p class="text-sm opacity-80 text-center">{{ 'act.invalid' | t }}</p>
              @if (s.info().bot_url) { <a class="btn btn-primary" [href]="s.info().bot_url" target="_blank" rel="noopener">{{ 'login.openBot' | t }}</a> }
            }
            @case ('form') {
              <div class="text-center text-3xl">🔑</div>
              <h1 class="text-xl font-bold text-center">{{ (info()?.has_password ? 'act.changeTitle' : 'act.createTitle') | t }}</h1>
              <p class="text-sm opacity-80 text-center">{{ 'act.hello' | t }} <b>{{ info()?.name }}</b></p>
              @if (error()) { <div role="alert" class="alert alert-error text-sm py-2">{{ error() }}</div> }
              <form class="grid gap-3" (ngSubmit)="save()">
                <input type="text" name="username" autocomplete="username" class="hidden" [value]="info()?.logins?.[0]?.value || ''" readonly />
                <label class="form-control"><span class="label-text">{{ 'act.new' | t }}</span>
                  <input class="input input-bordered" name="new-password" autocomplete="new-password" required minlength="10" maxlength="200" [type]="show() ? 'text' : 'password'" [ngModel]="pw()" (ngModelChange)="pw.set($event)" /></label>
                <progress class="progress h-1.5" [class]="strengthCls()" [value]="strength()" max="4"></progress>
                <span class="text-xs opacity-70 -mt-2">{{ 'act.rules' | t }}</span>
                <label class="form-control"><span class="label-text">{{ 'act.repeat' | t }}</span>
                  <input class="input input-bordered" name="repeat" autocomplete="new-password" required [type]="show() ? 'text' : 'password'" [ngModel]="pw2()" (ngModelChange)="pw2.set($event)" /></label>
                <label class="label cursor-pointer justify-start gap-2"><input type="checkbox" class="checkbox checkbox-sm" [checked]="show()" (change)="show.set(!show())" /><span class="label-text">{{ 'act.show' | t }}</span></label>
                <button class="btn btn-primary" [disabled]="busy() || !valid()">{{ busy() ? '…' : ('act.save' | t) }}</button>
              </form>
            }
            @case ('done') {
              <div class="text-center text-3xl">✅</div>
              <h1 class="text-xl font-bold text-center">{{ 'act.doneTitle' | t }}</h1>
              <p class="text-sm opacity-80">{{ 'act.loginWith' | t }}</p>
              <ul class="text-sm grid gap-1">@for (l of logins(); track l) { <li class="mono bg-base-200 rounded px-2 py-1">{{ l }}</li> }</ul>
              <p class="text-xs opacity-70">{{ 'act.codeNote' | t }}</p>
              <a class="btn btn-primary" routerLink="/entrar">{{ 'login.enter' | t }}</a>
            }
          }
        </div></div>
      </div>
    </div>`,
})
export class Activate implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  s = inject(Session);
  state = signal<'loading' | 'invalid' | 'form' | 'done'>('loading');
  info = signal<any>(null); error = signal(''); busy = signal(false); show = signal(false);
  pw = signal(''); pw2 = signal(''); logins = signal<string[]>([]);
  private token = '';
  strength = computed(() => { const p = this.pw(); let n = 0; if (p.length >= 10) n++; if (p.length >= 14) n++; if (/[a-zа-я]/.test(p) && /[A-ZА-Я]/.test(p)) n++; if (/\d/.test(p) && /[^\w\s]/.test(p)) n++; return n; });
  strengthCls = computed(() => ['progress-error', 'progress-error', 'progress-warning', 'progress-success', 'progress-success'][this.strength()]);
  valid = computed(() => this.pw().length >= 10 && this.pw() === this.pw2());

  async ngOnInit() {
    this.s.loadInfo();
    this.token = decodeURIComponent(location.hash.replace(/^#/, ''));
    history.replaceState(null, '', location.pathname); // el enlace no queda en el historial ni en la barra
    if (!/^[\w-]{20,100}$/.test(this.token)) { this.state.set('invalid'); return; }
    try { this.info.set(await this.api.get(`/api/portal/setup/${this.token}`)); this.state.set('form'); }
    catch { this.state.set('invalid'); }
  }
  async save() {
    if (!this.valid()) return;
    this.busy.set(true); this.error.set('');
    try {
      const r = await this.api.post('/api/portal/setup', { token: this.token, password: this.pw() });
      this.logins.set(r.logins.map((x: string) => (/^\d+$/.test(x) || x.includes('@') ? x : '@' + x)));
      this.pw.set(''); this.pw2.set(''); this.token = ''; this.state.set('done');
    } catch (e) {
      const x = e as ApiError;
      if (x.code === 'invalid_token') this.state.set('invalid');
      else this.error.set(this.i18n.t(x.code === 'validation' ? 'act.weak' : x.code === 'rate_limited' ? 'common.rateLimited' : 'common.error'));
    } finally { this.busy.set(false); }
  }
}

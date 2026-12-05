import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { Session } from '../core/session';
import { I18n, LangPicker, TPipe } from '../core/i18n';

// Entró con la clave temporal que le dio el admin: debe poner una suya antes de usar el área de clientes.
@Component({
  selector: 'p-change-password',
  imports: [FormsModule, TPipe, LangPicker],
  template: `
    <div class="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#2a2060] via-[#3b2f7a] to-[#5a4bb0]">
      <div class="w-full max-w-sm">
        <div class="flex justify-end mb-2"><p-lang class="text-white" /></div>
        <div class="card bg-base-100 shadow-2xl"><div class="card-body gap-3">
          <div class="text-center">
            <div class="text-3xl">🔑</div>
            <h1 class="text-2xl font-bold">{{ 'mc.title' | t }}</h1>
            <p class="text-sm opacity-70">{{ s.me()?.client?.name }} — {{ 'mc.subtitle' | t }}</p>
          </div>
          @if (error()) { <div role="alert" class="alert alert-error text-sm py-2">{{ error() }}</div> }
          <form class="grid gap-3" (ngSubmit)="save()" autocomplete="on">
            <input class="hidden" name="username" autocomplete="username" [value]="s.me()?.logins?.[0] || ''" readonly />
            <label class="form-control"><span class="label-text">{{ 'mc.current' | t }}</span>
              <input class="input input-bordered mono" name="current" autocomplete="current-password" required maxlength="200" [type]="show() ? 'text' : 'password'" [(ngModel)]="cur" /></label>
            <label class="form-control"><span class="label-text">{{ 'act.new' | t }}</span>
              <input class="input input-bordered" name="new" autocomplete="new-password" required minlength="10" maxlength="200" [type]="show() ? 'text' : 'password'" [(ngModel)]="nw" /></label>
            <label class="form-control"><span class="label-text">{{ 'act.repeat' | t }}</span>
              <input class="input input-bordered" name="repeat" autocomplete="new-password" required maxlength="200" [type]="show() ? 'text' : 'password'" [(ngModel)]="nw2" /></label>
            <label class="flex gap-2 items-center text-xs"><input type="checkbox" class="checkbox checkbox-xs" [checked]="show()" (change)="show.set(!show())" /> {{ 'act.show' | t }}</label>
            <p class="text-xs opacity-70">{{ 'act.rules' | t }}</p>
            <button class="btn btn-primary" [disabled]="busy() || !cur || nw.length < 10">{{ busy() ? '…' : ('mc.save' | t) }}</button>
            <button type="button" class="btn btn-ghost btn-sm" (click)="s.logout()">{{ 'acc.logout' | t }}</button>
          </form>
        </div></div>
      </div>
    </div>`,
})
export class ChangePassword {
  private api = inject(Api); private router = inject(Router); private i18n = inject(I18n);
  s = inject(Session);
  busy = signal(false); error = signal(''); show = signal(false);
  cur = ''; nw = ''; nw2 = '';
  async save() {
    this.error.set('');
    if (this.nw !== this.nw2) { this.error.set(this.i18n.t('su.mismatch')); return; }
    this.busy.set(true);
    try {
      await this.api.post('/api/portal/password', { current: this.cur, password: this.nw });
      this.cur = this.nw = this.nw2 = '';
      await this.s.load(); this.router.navigateByUrl('/');
    } catch (e) {
      const c = (e as ApiError).code;
      this.error.set(this.i18n.t(c === 'invalid_password' ? 'acc.wrongCurrent' : c === 'validation' ? 'act.weak' : 'common.error'));
    } finally { this.busy.set(false); }
  }
}

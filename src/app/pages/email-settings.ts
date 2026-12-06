import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { TPipe } from '../i18n/i18n';

// Panel → Correo: servidor SMTP, remitente, contraseña (cifrada, no se vuelve a mostrar) y correos de los admins.
// Cada campo vacío usa el valor del .env, que se ve como sugerencia gris en el campo.
@Component({
  selector: 'app-email-settings',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">✉️ {{ 'mail.title' | t }}</h1>
      @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!d() || busy()" (click)="save()">{{ 'common.save' | t }}</button> }
    </div>
    @if (d(); as d) {
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ 'wa.status' | t }}:</span>
            <span class="badge" [class]="d.ready ? 'badge-success' : 'badge-warning'">{{ (d.ready ? 'mail.ready' : 'mail.notReady') | t }}</span>
            @if (canEdit) { <button class="btn btn-xs ms-auto" (click)="brevo()">Brevo</button> }
          </div>
          <div class="text-xs opacity-70">{{ 'mail.envHint' | t }}</div>
          <div class="grid grid-cols-3 gap-3">
            <label class="form-control col-span-2"><span class="label-text">{{ 'mail.host' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="f.host" [placeholder]="d.env.host || 'smtp-relay.brevo.com'" [disabled]="!canEdit" /></label>
            <label class="form-control"><span class="label-text">{{ 'mail.port' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="f.port" inputmode="numeric" [placeholder]="d.env.port || '587'" [disabled]="!canEdit" /></label>
          </div>
          <label class="form-control"><span class="label-text">{{ 'mail.security' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="f.secure" [disabled]="!canEdit">
              <option value="">{{ 'mail.secEnv' | t }} ({{ d.env.secure ? 'SSL/TLS' : 'STARTTLS' }})</option>
              <option value="0">STARTTLS ({{ 'mail.port' | t }} 587)</option>
              <option value="1">SSL/TLS ({{ 'mail.port' | t }} 465)</option>
            </select></label>
          <label class="form-control"><span class="label-text">{{ 'mail.user' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="f.user" autocomplete="off" [placeholder]="d.env.user || ''" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'mail.pass' | t }}</span>
            <div class="join w-full">
              <input class="input input-bordered join-item grow font-mono" type="password" autocomplete="new-password" [(ngModel)]="pass" [disabled]="!canEdit"
                [placeholder]="(d.has_pass && !clearPass ? 'wa.secretSet' : d.env.has_pass ? 'mail.passEnv' : 'wa.secretUnset') | t" />
              @if (canEdit && d.has_pass) { <button type="button" class="btn join-item" [class.btn-error]="clearPass" (click)="clearPass = !clearPass">{{ 'wa.clear' | t }}</button> }
            </div></label>
          <label class="form-control"><span class="label-text">{{ 'mail.from' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="f.from" [placeholder]="d.env.from || 'Carlos VPN <no-reply@carlosvm.me>'" [disabled]="!canEdit" />
            <span class="label-text-alt opacity-70 mt-1">{{ 'mail.fromHelp' | t }}</span></label>
        </div></div>

        <div class="space-y-4">
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <label class="form-control"><span class="label-text">{{ 'mail.admins' | t }}</span>
              <input class="input input-bordered font-mono" [(ngModel)]="f.admins" placeholder="tu@correo.com" [disabled]="!canEdit" />
              <span class="label-text-alt opacity-70 mt-1">{{ 'mail.adminsHelp' | t }}</span></label>
            @if (d.env.admins.length) { <div class="text-xs opacity-70">{{ 'tg.envAdmins' | t }} <span class="font-mono">{{ d.env.admins.join(', ') }}</span></div> }
          </div></div>
          @if (canEdit) {
            <div class="card bg-base-100 shadow"><div class="card-body gap-3">
              <div class="font-semibold">{{ 'mail.test' | t }}</div>
              <div class="join w-full">
                <input class="input input-bordered join-item grow" type="email" [(ngModel)]="testTo" placeholder="tu@correo.com" />
                <button class="btn btn-primary join-item" [disabled]="!testTo || testing()" (click)="test()">{{ 'wa.send' | t }}</button>
              </div>
              <div class="text-xs opacity-70">{{ 'mail.testHelp' | t }}</div>
              @if (result(); as r) { <div class="text-sm break-words" [class.text-success]="r.ok" [class.text-error]="!r.ok">{{ r.ok ? ('mail.testOk' | t) : r.error }}</div> }
            </div></div>
          }
        </div>
      </div>
    }
  `,
})
export class EmailSettings implements OnInit {
  private api = inject(Api);
  act = inject(Act); auth = inject(Auth);
  canEdit = this.auth.can('settings/email', 'update');
  d = signal<any>(null); busy = signal(false);
  f: any = {}; pass = ''; clearPass = false;
  testTo = ''; testing = signal(false); result = signal<{ ok: boolean; error?: string } | null>(null);

  async ngOnInit() { await this.load(); }
  private take(r: any) {
    this.d.set(r); this.pass = ''; this.clearPass = false;
    this.f = { host: r.host || '', port: r.port ?? '', secure: r.secure === null || r.secure === undefined ? '' : r.secure ? '1' : '0', user: r.user || '', from: r.from || '', admins: (r.admins || []).join(', ') };
  }
  async load() { const r = await this.act.run(() => this.api.get('/api/email-admin')); if (r) this.take(r); }
  brevo() { this.f = { ...this.f, host: 'smtp-relay.brevo.com', port: 587, secure: '0' }; }
  async save() {
    const f = this.f;
    const body: any = { host: String(f.host).trim(), port: f.port === '' || f.port === null ? null : Number(f.port), secure: f.secure === '' ? null : f.secure === '1', user: String(f.user).trim(), from: String(f.from).trim(), admins: f.admins };
    if (this.pass) body.pass = this.pass; else if (this.clearPass) body.clear_pass = true;
    this.busy.set(true);
    const r = await this.act.run(() => this.api.put('/api/email-admin', body), 'common.saved');
    this.busy.set(false);
    if (r) this.take(r);
  }
  async test() {
    this.testing.set(true); this.result.set(null);
    try { await this.api.post('/api/email-admin/test', { to: this.testTo.trim() }); this.result.set({ ok: true }); }
    catch (e: any) { this.result.set({ ok: false, error: e?.body?.error || e?.message || 'Error' }); }
    this.testing.set(false);
  }
}

import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Realtime } from '../core/realtime';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

const BADGE: Record<string, string> = { connected: 'badge-success', qr: 'badge-warning', connecting: 'badge-info', starting: 'badge-info', error: 'badge-error', logged_out: 'badge-warning', offline: 'badge-error', off: 'badge-ghost' };

// Panel → WhatsApp: el bot de WhatsApp (modo QR o API oficial de Meta), su estado en vivo, el QR para vincularlo,
// las claves (se guardan cifradas y no se vuelven a mostrar) y un envío de prueba.
@Component({
  selector: 'app-whatsapp-settings',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">🟢 {{ 'wa.title' | t }}</h1>
      @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!d() || busy()" (click)="save()">{{ 'common.save' | t }}</button> }
    </div>
    <div class="alert alert-info text-sm mb-4">🇷🇺 {{ 'wa.russia' | t }}</div>

    @if (d(); as d) {
      <div class="grid gap-4 lg:grid-cols-2">
        <!-- Estado en vivo -->
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ 'wa.status' | t }}:</span>
            <span class="badge" [class]="badge(d.state.status)">{{ 'wa.st.' + d.state.status | t }}</span>
            @if (d.state.provider) { <span class="badge badge-outline">{{ (d.state.provider === 'cloud' ? 'wa.cloud' : 'wa.qr') | t }}</span> }
          </div>
          @if (d.state.status === 'offline') { <div class="text-sm opacity-70">{{ 'wa.offlineHelp' | t }}</div> }
          @if (d.state.error && d.state.status !== 'connected') { <div class="text-sm text-error break-words">{{ d.state.error }}</div> }
          @if (d.state.status === 'connected' && d.state.me) {
            <div class="text-sm">{{ 'wa.number' | t }}: <b>+{{ d.state.me.id }}</b> @if (d.state.me.name) { · {{ d.state.me.name }} }</div>
          }
          @if (s) {
            <div class="divider my-1"></div>
            <div class="text-sm font-semibold">✍️ {{ 'wa.greeting' | t }}</div>
            <div class="tabs tabs-boxed tabs-xs w-fit">@for (l of glangs; track l) { <a class="tab uppercase" [class.tab-active]="gl === l" (click)="gl = l">{{ l }}</a> }</div>
            <input class="input input-bordered input-sm" maxlength="120" [(ngModel)]="s.greeting[gl]" [placeholder]="d.settings.greeting_defaults?.[gl] || ''" [disabled]="!canEdit" />
            <div class="text-xs opacity-70">{{ 'wa.greetingHelp' | t }}</div>
          }
          @if (d.link) {
            <div class="divider my-1"></div>
            <div class="text-sm font-semibold">{{ 'wa.clientLink' | t }}</div>
            <div class="join w-full"><input class="input input-bordered input-sm join-item grow font-mono text-xs" [value]="d.link" readonly /><button type="button" class="btn btn-sm join-item" (click)="act.copy(d.link)">{{ 'common.copy' | t }}</button></div>
            <div class="text-xs opacity-70">{{ 'wa.clientLinkHelp' | t }}</div>
          }
          @if (d.state.status === 'qr' && d.state.qr) {
            <div class="font-semibold">{{ 'wa.scanTitle' | t }}</div>
            <img [src]="d.state.qr" alt="QR" class="w-64 h-64 bg-white p-2 rounded-box self-center" />
            <div class="text-sm opacity-80">{{ 'wa.scanSteps' | t }}</div>
          }
          @if (canEdit && d.settings.enabled) {
            <div class="flex flex-wrap gap-2 mt-1">
              <button class="btn btn-sm" (click)="cmd('restart')">↻ {{ 'wa.reconnect' | t }}</button>
              @if (d.settings.provider === 'qr') { <button class="btn btn-sm btn-outline btn-error" (click)="cmd('logout')">⛓️‍💥 {{ 'wa.logout' | t }}</button> }
            </div>
          }
        </div></div>

        <!-- Modo y admins -->
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-success" [(ngModel)]="s.enabled" [disabled]="!canEdit" /><span class="font-semibold">{{ 'wa.enabled' | t }}</span></label>
          <div class="font-semibold text-sm">{{ 'wa.provider' | t }}</div>
          @for (p of ['qr', 'cloud']; track p) {
            <label class="flex gap-3 items-start p-3 rounded-box border cursor-pointer" [class.border-primary]="s.provider === p" [class.border-base-300]="s.provider !== p">
              <input type="radio" class="radio radio-primary mt-1" name="prov" [value]="p" [(ngModel)]="s.provider" [disabled]="!canEdit" />
              <div><div class="font-medium">{{ (p === 'qr' ? 'wa.qr' : 'wa.cloud') | t }}</div><div class="text-xs opacity-70">{{ (p === 'qr' ? 'wa.qrDesc' : 'wa.cloudDesc') | t }}</div></div>
            </label>
          }
          <label class="form-control"><span class="label-text">{{ 'wa.admins' | t }}</span>
            <input class="input input-bordered font-mono" [(ngModel)]="admins" placeholder="51987654321, 79161234567" [disabled]="!canEdit" />
            <span class="label-text-alt opacity-70 mt-1">{{ 'wa.adminsHelp' | t }}</span></label>
          @if (d.env_admins.length) { <div class="text-xs opacity-70">{{ 'wa.envAdmins' | t }} <span class="font-mono">{{ d.env_admins.join(', ') }}</span></div> }
        </div></div>

        <!-- API oficial -->
        @if (s.provider === 'cloud') {
          <div class="card bg-base-100 shadow lg:col-span-2"><div class="card-body gap-3">
            <div class="font-semibold">{{ 'wa.cloudTitle' | t }}</div>
            <div class="text-xs opacity-70">{{ 'wa.cloudSteps' | t }}</div>
            <div class="grid gap-3 md:grid-cols-2">
              <label class="form-control"><span class="label-text">{{ 'wa.phoneId' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="s.cloud.phone_number_id" inputmode="numeric" [disabled]="!canEdit" /></label>
              <label class="form-control"><span class="label-text">{{ 'wa.wabaId' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="s.cloud.waba_id" inputmode="numeric" [disabled]="!canEdit" /></label>
              @for (k of secrets; track k.k) {
                <label class="form-control"><span class="label-text">{{ k.l | t }}</span>
                  <div class="join w-full">
                    <input class="input input-bordered join-item grow font-mono" type="password" autocomplete="new-password" [(ngModel)]="sec[k.k]" [disabled]="!canEdit"
                      [placeholder]="(d.settings.cloud['has_' + k.k] && !clear[k.k] ? 'wa.secretSet' : 'wa.secretUnset') | t" />
                    @if (canEdit && d.settings.cloud['has_' + k.k]) { <button type="button" class="btn join-item" [class.btn-error]="clear[k.k]" (click)="clear[k.k] = !clear[k.k]">{{ 'wa.clear' | t }}</button> }
                  </div></label>
              }
              <label class="form-control"><span class="label-text">{{ 'wa.webhook' | t }}</span>
                <div class="join w-full"><input class="input input-bordered join-item grow font-mono text-xs" [value]="d.webhook_url" readonly /><button type="button" class="btn join-item" (click)="act.copy(d.webhook_url)">{{ 'common.copy' | t }}</button></div></label>
              <label class="form-control"><span class="label-text">{{ 'wa.verify' | t }}</span>
                <div class="join w-full"><input class="input input-bordered join-item grow font-mono text-xs" [(ngModel)]="s.cloud.verify_token" [disabled]="!canEdit" /><button type="button" class="btn join-item" (click)="act.copy(s.cloud.verify_token)">{{ 'common.copy' | t }}</button></div></label>
              <label class="form-control"><span class="label-text">{{ 'wa.template' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="s.cloud.template_name" placeholder="aviso_carlos_vpn" [disabled]="!canEdit" /></label>
              <div class="grid grid-cols-2 gap-3">
                <label class="form-control"><span class="label-text">{{ 'wa.templateLang' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="s.cloud.template_lang" placeholder="es" [disabled]="!canEdit" /></label>
                <label class="form-control"><span class="label-text">{{ 'wa.apiVersion' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="s.cloud.api_version" placeholder="v25.0" [disabled]="!canEdit" /></label>
              </div>
            </div>
            <div class="text-xs opacity-70">{{ 'wa.templateHelp' | t }}</div>
          </div></div>
        }

        <!-- Prueba -->
        @if (canEdit) {
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="font-semibold">{{ 'wa.test' | t }}</div>
            <div class="join w-full">
              <input class="input input-bordered join-item grow font-mono" [(ngModel)]="testTo" [placeholder]="'wa.testTo' | t" inputmode="tel" />
              <button class="btn btn-primary join-item" [disabled]="!testTo || testing()" (click)="test()">{{ 'wa.send' | t }}</button>
            </div>
            @if (testState()) {
              <div class="text-sm" [class.text-error]="testState() === 'failed'">{{ ('wa.test' + (testState() === 'sent' ? 'Sent' : testState() === 'failed' ? 'Failed' : 'Queued')) | t }} {{ testError() }}</div>
            }
          </div></div>
        }
      </div>
    }
  `,
})
export class WhatsappSettings implements OnInit, OnDestroy {
  private api = inject(Api); private rt = inject(Realtime); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canEdit = this.auth.can('settings/whatsapp', 'update');
  secrets = [{ k: 'access_token', l: 'wa.token' }, { k: 'app_secret', l: 'wa.appSecret' }];
  d = signal<any>(null); busy = signal(false);
  s: any = null; admins = '';
  glangs = ['es', 'en', 'ru', 'zh', 'ar', 'hi', 'bn']; gl = 'es';
  sec: Record<string, string> = { access_token: '', app_secret: '' };
  clear: Record<string, boolean> = { access_token: false, app_secret: false };
  testTo = ''; testing = signal(false); testState = signal(''); testError = signal('');
  private sub?: Subscription; private timer: any; private poll: any;

  badge = (st: string) => BADGE[st] || 'badge-ghost';

  async ngOnInit() {
    await this.load();
    this.rt.start();
    this.sub = this.rt.events.subscribe((e: any) => { if (e.type === 'wa_state') this.refreshState(); });
    this.timer = setInterval(() => this.refreshState(), 20000); // por si el socket no está: el QR cambia cada ~20 s
  }
  ngOnDestroy() { this.sub?.unsubscribe(); clearInterval(this.timer); clearInterval(this.poll); }

  private take(r: any) {
    this.d.set(r);
    this.s = structuredClone(r.settings); this.s.greeting ||= {};
    this.admins = (r.settings.admins || []).join(', ');
    this.sec = { access_token: '', app_secret: '' }; this.clear = { access_token: false, app_secret: false };
  }
  async load() { const r = await this.act.run(() => this.api.get('/api/whatsapp-admin')); if (r) this.take(r); }
  // Solo el estado (no pisa lo que se está editando).
  async refreshState() {
    try { const r: any = await this.api.get('/api/whatsapp-admin'); const cur = this.d(); if (cur) this.d.set({ ...cur, state: r.state, env_admins: r.env_admins, link: r.link }); } catch { /* se reintenta */ }
  }
  async save() {
    const s = this.s, cloud: any = { phone_number_id: s.cloud.phone_number_id, waba_id: s.cloud.waba_id, verify_token: s.cloud.verify_token, template_name: s.cloud.template_name, template_lang: s.cloud.template_lang, api_version: s.cloud.api_version };
    for (const k of ['access_token', 'app_secret']) { if (this.sec[k].trim()) cloud[k] = this.sec[k].trim(); else if (this.clear[k]) cloud[`clear_${k}`] = true; }
    this.busy.set(true);
    const r = await this.act.run(() => this.api.put('/api/whatsapp-admin', { enabled: !!s.enabled, provider: s.provider, admins: this.admins, greeting: s.greeting, cloud }), 'common.saved');
    this.busy.set(false);
    if (r) this.take(r);
  }
  async cmd(c: 'logout' | 'restart') {
    if (c === 'logout' && !confirm(this.i18n.t('wa.logoutAsk'))) return;
    if (await this.act.run(() => this.api.post(`/api/whatsapp-admin/${c}`), 'common.saved')) setTimeout(() => this.refreshState(), 2500);
  }
  async test() {
    this.testing.set(true); this.testState.set(''); this.testError.set('');
    const r: any = await this.act.run(() => this.api.post('/api/whatsapp-admin/test', { to: this.testTo }));
    this.testing.set(false);
    if (!r) return;
    this.testState.set('queued');
    let n = 0; clearInterval(this.poll);
    this.poll = setInterval(async () => {
      n++;
      try {
        const x: any = await this.api.get(`/api/whatsapp-admin/test/${r.queued}`);
        if (x.state === 'sent') { this.testState.set('sent'); clearInterval(this.poll); }
        else if (['failed', 'expired'].includes(x.state) || (x.error && n > 3)) { this.testState.set('failed'); this.testError.set(x.error ? `(${x.error})` : ''); if (x.state !== 'pending') clearInterval(this.poll); }
      } catch { /* sigue */ }
      if (n >= 30) clearInterval(this.poll);
    }, 2000);
  }
}

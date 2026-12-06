import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Realtime } from '../core/realtime';
import { Act } from '../shared/act';
import { TPipe } from '../i18n/i18n';

const BADGE: Record<string, string> = { connected: 'badge-success', starting: 'badge-info', error: 'badge-error', offline: 'badge-error', off: 'badge-ghost' };

// Panel → Telegram: token del bot (cifrado, no se vuelve a mostrar), IDs de los admins, enlace del bot, estado y prueba.
// Lo que se deja vacío sigue usando el .env del servidor.
@Component({
  selector: 'app-telegram-settings',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">✈️ {{ 'tg.title' | t }}</h1>
      @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!d() || busy()" (click)="save()">{{ 'common.save' | t }}</button> }
    </div>
    @if (d(); as d) {
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ 'wa.status' | t }}:</span>
            <span class="badge" [class]="badge(d.state.status)">{{ 'tg.st.' + d.state.status | t }}</span>
            @if (d.state.source) { <span class="badge badge-outline">{{ (d.state.source === 'panel' ? 'tg.fromPanel' : 'tg.fromEnv') | t }}</span> }
          </div>
          @if (d.state.status === 'connected' && d.state.me) {
            <div class="text-sm">{{ 'tg.bot' | t }}: <a class="link" [href]="'https://t.me/' + d.state.me.username" target="_blank" rel="noopener">&#64;{{ d.state.me.username }}</a> · {{ d.state.me.name }}</div>
          }
          @if (d.state.error && d.state.status !== 'connected') { <div class="text-sm text-error break-words">{{ d.state.error }}</div> }
          @if (d.state.status === 'offline') { <div class="text-sm opacity-70">{{ 'tg.offlineHelp' | t }}</div> }
          @if (canEdit) { <div><button class="btn btn-sm" (click)="restart()">↻ {{ 'wa.reconnect' | t }}</button></div> }
        </div></div>

        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <label class="form-control"><span class="label-text">{{ 'tg.token' | t }}</span>
            <div class="join w-full">
              <input class="input input-bordered join-item grow font-mono" type="password" autocomplete="new-password" [(ngModel)]="token" [disabled]="!canEdit"
                [placeholder]="(d.settings.has_token && !clearToken ? 'wa.secretSet' : 'tg.tokenEnv') | t" />
              @if (canEdit && d.settings.has_token) { <button type="button" class="btn join-item" [class.btn-error]="clearToken" (click)="clearToken = !clearToken">{{ 'wa.clear' | t }}</button> }
            </div>
            <span class="label-text-alt opacity-70 mt-1">{{ 'tg.tokenHelp' | t }}</span></label>
          <label class="form-control"><span class="label-text">{{ 'tg.admins' | t }}</span>
            <input class="input input-bordered font-mono" [(ngModel)]="admins" placeholder="123456789, 987654321" [disabled]="!canEdit" />
            <span class="label-text-alt opacity-70 mt-1">{{ 'tg.adminsHelp' | t }}</span></label>
          @if (d.settings.env_admins.length) { <div class="text-xs opacity-70">{{ 'tg.envAdmins' | t }} <span class="font-mono">{{ d.settings.env_admins.join(', ') }}</span></div> }
          <label class="form-control"><span class="label-text">{{ 'tg.botUrl' | t }}</span>
            <input class="input input-bordered font-mono" [(ngModel)]="botUrl" [placeholder]="d.settings.effective_bot_url || 'https://t.me/...'" [disabled]="!canEdit" />
            <span class="label-text-alt opacity-70 mt-1">{{ 'tg.botUrlHelp' | t }}</span></label>
        </div></div>

        @if (canEdit) {
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="font-semibold">{{ 'tg.test' | t }}</div>
            <div class="join w-full">
              <input class="input input-bordered join-item grow font-mono" [(ngModel)]="testTo" [placeholder]="'tg.testTo' | t" inputmode="numeric" />
              <button class="btn btn-primary join-item" [disabled]="!testTo || testing()" (click)="test()">{{ 'wa.send' | t }}</button>
            </div>
            @if (testState()) { <div class="text-sm" [class.text-error]="testState() === 'failed'">{{ ('wa.test' + (testState() === 'sent' ? 'Sent' : testState() === 'failed' ? 'Failed' : 'Queued')) | t }} {{ testError() }}</div> }
          </div></div>
        }
      </div>
    }
  `,
})
export class TelegramSettings implements OnInit, OnDestroy {
  private api = inject(Api); private rt = inject(Realtime);
  act = inject(Act); auth = inject(Auth);
  canEdit = this.auth.can('settings/telegram', 'update');
  d = signal<any>(null); busy = signal(false);
  token = ''; clearToken = false; admins = ''; botUrl = '';
  testTo = ''; testing = signal(false); testState = signal(''); testError = signal('');
  private sub?: Subscription; private timer: any; private poll: any;
  badge = (st: string) => BADGE[st] || 'badge-ghost';

  async ngOnInit() {
    await this.load();
    this.rt.start();
    this.sub = this.rt.events.subscribe((e: any) => { if (e.type === 'tg_state') this.refreshState(); });
    this.timer = setInterval(() => this.refreshState(), 30000);
  }
  ngOnDestroy() { this.sub?.unsubscribe(); clearInterval(this.timer); clearInterval(this.poll); }
  private take(r: any) { this.d.set(r); this.token = ''; this.clearToken = false; this.admins = (r.settings.admins || []).join(', '); this.botUrl = r.settings.bot_url || ''; }
  async load() { const r = await this.act.run(() => this.api.get('/api/telegram-admin')); if (r) this.take(r); }
  async refreshState() { try { const r: any = await this.api.get('/api/telegram-admin'); const cur = this.d(); if (cur) this.d.set({ ...cur, state: r.state, settings: { ...cur.settings, effective_bot_url: r.settings.effective_bot_url } }); } catch { /* se reintenta */ } }
  async save() {
    const body: any = { admins: this.admins, bot_url: this.botUrl.trim() };
    if (this.token.trim()) body.token = this.token.trim(); else if (this.clearToken) body.clear_token = true;
    this.busy.set(true);
    const r = await this.act.run(() => this.api.put('/api/telegram-admin', body), 'common.saved');
    this.busy.set(false);
    if (r) { this.take(r); setTimeout(() => this.refreshState(), 4000); }
  }
  async restart() { if (await this.act.run(() => this.api.post('/api/telegram-admin/restart'), 'common.saved')) setTimeout(() => this.refreshState(), 4000); }
  async test() {
    this.testing.set(true); this.testState.set(''); this.testError.set('');
    const r: any = await this.act.run(() => this.api.post('/api/telegram-admin/test', { to: this.testTo.trim() }));
    this.testing.set(false);
    if (!r) return;
    this.testState.set('queued');
    let n = 0; clearInterval(this.poll);
    this.poll = setInterval(async () => {
      n++;
      try {
        const x: any = await this.api.get(`/api/telegram-admin/test/${r.queued}`);
        if (x.state === 'sent') { this.testState.set('sent'); clearInterval(this.poll); }
        else if (['failed', 'expired'].includes(x.state) || (x.error && n > 3)) { this.testState.set('failed'); this.testError.set(x.error ? `(${x.error})` : ''); if (x.state !== 'pending') clearInterval(this.poll); }
      } catch { /* sigue */ }
      if (n >= 30) clearInterval(this.poll);
    }, 2000);
  }
}

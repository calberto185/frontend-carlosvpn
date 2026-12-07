import { Component, OnDestroy, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from './act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

type Mode = 'password' | 'custom' | 'link';
type Ch = 'telegram' | 'whatsapp' | 'email';
export interface PortalAccessAuto { mode: Mode; channels: Ch[] }

// Acceso web del cliente (área de clientes): crear o renovar su clave / enlace y enviárselo por Telegram, WhatsApp o correo.
// La clave se muestra UNA sola vez (no queda guardada en ninguna parte). Con [auto] se crea y envía al abrir
// (lo usa el alta de clientes), solo por los canales que estén disponibles.
@Component({
  selector: 'app-portal-access',
  imports: [FormsModule, TPipe],
  template: `
    <div class="modal modal-open" (click)="closed.emit()"><div class="modal-box max-w-xl" (click)="$event.stopPropagation()">
      <h3 class="font-bold text-lg">🔐 {{ 'pa.title' | t }} — {{ name() }}</h3>
      @if (info(); as i) {
        @if (!res()) {
          <div class="text-sm mt-2 flex flex-wrap gap-2 items-center">
            @if (i.enabled) {
              <span class="badge" [class]="i.must_change ? 'badge-warning' : 'badge-success'">{{ (i.must_change ? 'pa.pending' : 'pa.active') | t }}</span>
              <span class="opacity-70">{{ 'pa.setAt' | t }}: {{ i18n.date(i.set_at) }} · {{ 'pa.devices' | t }}: {{ i.devices.length }}</span>
              @if (i.locked_until) { <span class="badge badge-error">{{ 'pa.locked' | t }}</span> }
            } @else { <span class="badge badge-ghost">{{ 'pa.none' | t }}</span> }
          </div>
          <div class="text-xs opacity-70 mt-1">{{ 'pa.logins' | t }}: {{ shownLogins(i.logins) || '—' }}</div>
          @if (!i.logins.length) { <div class="alert alert-warning mt-3 text-sm">{{ 'pa.noLogins' | t }}</div> }

          @if (canEdit && i.logins.length) {
            <div class="mt-4 space-y-2">
              <div class="font-semibold text-sm">{{ 'pa.how' | t }}</div>
              @for (m of modes; track m) {
                <label class="flex gap-2 items-start cursor-pointer"><input type="radio" class="radio radio-sm mt-0.5" name="pamode" [value]="m" [(ngModel)]="mode" />
                  <span><span class="font-medium">{{ 'pa.mode.' + m | t }}</span><br /><span class="text-xs opacity-70">{{ 'pa.modeHint.' + m | t }}</span></span></label>
              }
              @if (mode === 'custom') { <input class="input input-bordered input-sm w-full font-mono" type="text" autocomplete="new-password" minlength="10" maxlength="200" [placeholder]="'pa.customPh' | t" [(ngModel)]="custom" /> }

              <div class="font-semibold text-sm pt-2">{{ 'pa.sendBy' | t }}</div>
              <div class="flex flex-wrap gap-4">
                @for (c of chs; track c) {
                  <label class="flex gap-2 items-center" [class.opacity-50]="!i.channels[c].ok" [title]="i.channels[c].ok ? '' : ('acc.reason.' + i.channels[c].reason | t)">
                    <input type="checkbox" class="checkbox checkbox-sm" [disabled]="!i.channels[c].ok" [checked]="sel.has(c)" (change)="toggle(c)" /> {{ 'pa.ch.' + c | t }}</label>
                }
              </div>
              <label class="form-control w-48"><span class="label-text text-xs">{{ 'acc.msgLang' | t }}</span>
                <select class="select select-bordered select-sm" [(ngModel)]="lang"><option value="">{{ 'pa.clientLang' | t }}</option>@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
              @if (i.enabled && mode !== 'link') { <div class="text-xs text-warning">{{ 'pa.renewWarn' | t }}</div> }
              @if (!i.code_channel) { <div class="text-xs opacity-70">{{ 'pa.noSecondFactor' | t }}</div> }
            </div>
          }
          <div class="modal-action flex-wrap">
            @if (canEdit && i.enabled) {
              <button class="btn btn-ghost btn-sm" (click)="logoutAll()">{{ 'pa.logoutAll' | t }}</button>
              @if (i.locked_until) { <button class="btn btn-ghost btn-sm" (click)="unlock()">{{ 'pa.unlock' | t }}</button> }
              @if (i.mfa) { <button class="btn btn-ghost btn-sm" [title]="'mfa.resetHelp' | t" (click)="resetMfa()">🔐 {{ 'mfa.reset' | t }}</button> }
              <button class="btn btn-ghost btn-sm text-error" (click)="disable()">{{ 'pa.disable' | t }}</button>
            }
            <span class="grow"></span>
            <button class="btn btn-sm" (click)="closed.emit()">{{ 'common.close' | t }}</button>
            @if (canEdit && i.logins.length) { <button class="btn btn-primary btn-sm" [disabled]="busy() || (mode === 'custom' && custom.trim().length < 10)" (click)="grant()">{{ (i.enabled ? 'pa.renew' : 'pa.create') | t }}</button> }
          </div>
        } @else {
          @let r = res();
          <div class="alert alert-success mt-3 text-sm">{{ (r.mode === 'link' ? 'pa.doneLink' : 'pa.donePw') | t }}</div>
          <div class="mt-3 space-y-2 text-sm">
            <div><span class="opacity-70">{{ 'pa.url' | t }}:</span> <a class="link" [href]="r.portal_url" target="_blank" rel="noopener">{{ r.portal_url }}</a></div>
            <div><span class="opacity-70">{{ 'pa.logins' | t }}:</span> {{ r.logins.join(' · ') }}</div>
            @if (r.password) {
              <div class="flex items-center gap-2"><span class="opacity-70">{{ 'pa.password' | t }}:</span>
                <code class="text-lg bg-base-200 px-2 py-1 rounded select-all">{{ r.password }}</code>
                <button class="btn btn-xs" (click)="act.copy(r.password)">{{ 'common.copy' | t }}</button></div>
              <div class="text-xs text-warning">{{ 'pa.onceWarn' | t }}</div>
            }
            @if (r.link) { <div class="flex items-center gap-2 min-w-0"><span class="opacity-70 shrink-0">{{ 'pa.link' | t }}:</span><span class="truncate font-mono text-xs">{{ r.link }}</span><button class="btn btn-xs" (click)="act.copy(r.link)">{{ 'common.copy' | t }}</button></div> }
            <div class="divider my-1"></div>
            @for (d of sends(); track d.channel) {
              <div class="flex items-center gap-2">
                <span class="w-24">{{ 'pa.ch.' + d.channel | t }}</span>
                @if (d.channel === 'whatsapp' && d.wa_url) { <a class="btn btn-success btn-xs" [href]="d.wa_url" target="_blank" rel="noopener">{{ 'pa.openWa' | t }}</a> }
                @else { <span class="badge badge-sm" [class]="d.state === 'sent' ? 'badge-success' : d.state === 'failed' || d.state === 'expired' ? 'badge-error' : 'badge-ghost'">{{ 'pa.st.' + d.state | t }}</span>@if (d.error) { <span class="text-xs text-error truncate">{{ d.error }}</span> } }
              </div>
            } @empty { <div class="text-xs opacity-70">{{ 'pa.notSent' | t }}</div> }
            <button class="btn btn-xs btn-ghost" (click)="act.copy(r.message)">{{ 'acc.copyMsg' | t }}</button>
          </div>
          <div class="modal-action"><button class="btn btn-sm" (click)="done()">{{ 'common.close' | t }}</button></div>
        }
      } @else { <div class="skeleton h-40 w-full mt-3"></div> }
    </div></div>`,
})
export class PortalAccess implements OnInit, OnDestroy {
  clientId = input.required<string>();
  name = input<string>('');
  auto = input<PortalAccessAuto | null>(null);
  closed = output<void>();
  changed = output<void>();

  private api = inject(Api); act = inject(Act); i18n = inject(I18n); private auth = inject(Auth);
  canEdit = this.auth.can('clients', 'update');
  langs = LANGS; modes: Mode[] = ['password', 'custom', 'link']; chs: Ch[] = ['telegram', 'whatsapp', 'email'];
  info = signal<any>(null); res = signal<any>(null); sends = signal<any[]>([]); busy = signal(false);
  mode: Mode = 'password'; custom = ''; lang = ''; sel = new Set<Ch>();
  private timer: ReturnType<typeof setInterval> | null = null;

  shownLogins = (l: string[]) => (l || []).map((k) => (k.includes('@') || k.startsWith('+') || /^\d+$/.test(k) ? k : '@' + k)).join(' · ');

  async ngOnInit() {
    const i = await this.act.run(() => this.api.get(`/api/clients/${this.clientId()}/portal`));
    if (!i) return;
    this.info.set(i);
    // Por defecto se envía por todo lo disponible.
    for (const c of this.chs) if (i.channels[c].ok) this.sel.add(c);
    const a = this.auto();
    if (a && i.logins.length) { this.mode = a.mode; this.sel = new Set(a.channels.filter((c) => i.channels[c].ok)); await this.grant(); }
  }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); }
  toggle(c: Ch) { if (this.sel.has(c)) this.sel.delete(c); else this.sel.add(c); }

  async grant() {
    if (this.info()?.enabled && this.mode !== 'link' && !this.auto() && !confirm(this.i18n.t('pa.renewAsk'))) return;
    this.busy.set(true);
    const body = { mode: this.mode === 'link' ? 'link' : 'password', password: this.mode === 'custom' ? this.custom.trim() : '', channels: [...this.sel], lang: this.lang || undefined };
    const r = await this.act.run(() => this.api.post(`/api/clients/${this.clientId()}/portal`, body));
    this.busy.set(false);
    if (!r) return;
    this.custom = '';
    this.res.set(r);
    this.sends.set(Object.entries(r.sent || {}).map(([channel, v]: [string, any]) => ({ channel, id: v.queued || null, wa_url: v.wa_url || null, state: v.queued ? 'pending' : 'ready', error: '' })));
    this.changed.emit();
    this.watch();
  }
  // Estado en vivo de los envíos por Telegram y correo (cada 2 s, como mucho 1 minuto).
  private watch() {
    const ids = this.sends().filter((d) => d.id).map((d) => d.id);
    if (!ids.length) return;
    let n = 0;
    this.timer = setInterval(async () => {
      n++;
      try {
        const r: any = await this.api.get(`/api/clients/${this.clientId()}/portal/deliveries`, { ids: ids.join(',') });
        const by = new Map<string, any>(r.deliveries.map((d: any) => [d.id, d]));
        this.sends.update((xs) => xs.map((x) => (x.id && by.has(x.id) ? { ...x, state: by.get(x.id).state, error: by.get(x.id).error } : x)));
      } catch { /* se reintenta */ }
      if (n >= 30 || this.sends().every((d) => !d.id || ['sent', 'failed', 'expired'].includes(d.state))) { clearInterval(this.timer!); this.timer = null; }
    }, 2000);
  }
  done() { this.closed.emit(); }
  private async reload() { const i = await this.act.run(() => this.api.get(`/api/clients/${this.clientId()}/portal`)); if (i) this.info.set(i); this.changed.emit(); }
  async logoutAll() { if (await this.act.run(() => this.api.post(`/api/clients/${this.clientId()}/portal/logout-all`), 'pa.loggedOut')) this.reload(); }
  async resetMfa() { if (!confirm(this.i18n.t('mfa.resetConfirm'))) return; if (await this.act.run(() => this.api.delete(`/api/clients/${this.clientId()}/portal/mfa`), 'common.saved')) this.reload(); }
  async unlock() { if (await this.act.run(() => this.api.post(`/api/clients/${this.clientId()}/portal/unlock`), 'pa.unlocked')) this.reload(); }
  async disable() {
    if (!confirm(this.i18n.t('pa.disableAsk'))) return;
    if (await this.act.run(() => this.api.delete(`/api/clients/${this.clientId()}/portal`), 'pa.disabled')) this.reload();
  }
}

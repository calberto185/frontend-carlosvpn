import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';
import { PortalAccess, PortalAccessAuto } from '../shared/portal-access';

const STAGES = ['lead', 'contactado', 'activo', 'riesgo', 'inactivo'];
const STATES = ['pendiente', 'activo', 'suspendido', 'bloqueado'];
const SOURCES = ['telegram', 'whatsapp', 'web', 'referido', 'directo', 'otro'];
const EMPTY = () => ({ name: '', email: '', whatsapp: '', telegram_id: '', country: '', lang: '', tags: '', pipeline_stage: 'lead', source: '', state: 'pendiente', preferred_channel: '', main_device: '', timezone: '', terms_accepted: false, terms_at: null, terms_via: '', marketing: true, marketing_at: null, marketing_via: '', doc_type: '', doc_number: '', legal_name: '', address: '' });

@Component({
  selector: 'app-clients',
  imports: [FormsModule, TPipe, PortalAccess],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">{{ 'clients.title' | t }}</h1>
      @if (auth.can('clients', 'create')) { <button class="btn btn-primary btn-sm" (click)="open()">+ {{ 'clients.new' | t }}</button> }
    </div>
    <div class="flex flex-wrap gap-2 mb-3">
      <input class="input input-bordered input-sm" [placeholder]="'common.search' | t" [(ngModel)]="q" (keyup.enter)="load()" />
      <select class="select select-bordered select-sm" [(ngModel)]="stage" (change)="load()"><option value="">{{ 'clients.stage' | t }}: {{ 'common.all' | t }}</option>@for (s of stages; track s) { <option [value]="s">{{ 'stage.' + s | t }}</option> }</select>
      <select class="select select-bordered select-sm" [(ngModel)]="state" (change)="load()"><option value="">{{ 'clients.state' | t }}: {{ 'common.all' | t }}</option>@for (s of states; track s) { <option [value]="s">{{ 'cstate.' + s | t }}</option> }</select>
      <button class="btn btn-sm" (click)="load()">{{ 'common.search' | t }}</button>
      <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-success toggle-sm" [(ngModel)]="onlyIn" /><span class="label-text">🟢 {{ 'ses.onlyIn' | t }} ({{ inCount() }})</span></label>
      @if (auth.can('clients', 'update')) { <button class="btn btn-sm btn-ghost" (click)="openReq()">⚙ {{ 'req.btn' | t }}</button> }
      @if (auth.can('clients', 'update') && inCount()) { <button class="btn btn-sm btn-outline btn-warning" (click)="closeEveryone()">🔌 {{ 'ses.closeAll' | t }}</button> }
      @if (auth.can('clients', 'delete')) {
        <label class="label cursor-pointer gap-2 ms-auto"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="erased" (change)="sel.clear(); load()" /><span class="label-text">🧹 {{ 'del.showErased' | t }}</span></label>
        @if (sel.size) { <button class="btn btn-sm btn-error" (click)="bulkDelete()">🗑 {{ tn('del.bulkBtn', sel.size) }}</button> }
      }
    </div>
    @if (!erased) {
      <div class="flex flex-wrap gap-2 mb-3">
        @for (k of svcKeys; track k) {
          <button class="btn btn-sm" [class.btn-active]="svcF === k" [class.btn-outline]="svcF !== k" (click)="svcF = svcF === k ? '' : k">{{ svcIcon[k] }} {{ 'svc.f.' + k | t }} <span class="badge badge-sm">{{ svcCount(k) }}</span></button>
        }
        @if (emailOnlyCount()) {
          <button class="btn btn-sm" [class.btn-active]="emailOnlyF" [class.btn-outline]="!emailOnlyF" (click)="emailOnlyF = !emailOnlyF" [title]="'cli.emailOnlyHelp' | t">📧 {{ 'cli.emailOnly' | t }} <span class="badge badge-sm">{{ emailOnlyCount() }}</span></button>
        }
      </div>
    }
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table">
        <thead><tr>@if (bulk()) { <th class="w-8"><input type="checkbox" class="checkbox checkbox-sm" [checked]="sel.size && sel.size === list().length" (change)="toggleAll($event)" /></th> }<th>{{ 'common.name' | t }}</th><th>{{ 'svc.col' | t }}</th><th>{{ 'clients.stage' | t }}</th><th>{{ 'clients.state' | t }}</th><th>{{ 'common.tags' | t }}</th><th>{{ 'clients.whatsapp' | t }}</th><th>mivpn</th></tr></thead>
        <tbody>
          @for (c of rows(); track c.id) {
            <tr class="hover cursor-pointer" (click)="detail(c.id)">
              @if (bulk()) { <td (click)="$event.stopPropagation()"><input type="checkbox" class="checkbox checkbox-sm" [checked]="sel.has(c.id)" (change)="toggle(c.id)" /></td> }
              <td><div class="font-medium">{{ c.name }}@if (c.contact_pref === 'email_only') { <span class="badge badge-sm badge-ghost ms-1" [title]="'cli.emailOnlyHelp' | t">📧 {{ 'cli.emailOnly' | t }}</span> }</div><div class="text-xs opacity-60">{{ c.email }}</div></td>
              <td class="whitespace-nowrap">
                @if (c.svc; as v) {
                  <span class="badge badge-sm" [class]="svcCls[v.service]">{{ svcIcon[v.service] }} {{ 'svc.s.' + v.service | t }}@if (v.live > 1) { · {{ v.live }} }</span>
                  @if (v.courtesy) { <span class="badge badge-sm badge-secondary ms-1">{{ v.no_expiry ? '♾' : '🎁' }}</span> }
                  @if (v.provisional) { <span class="badge badge-sm badge-warning ms-1">⏳</span> }
                  @if (v.live) { <div class="text-xs opacity-70 mt-0.5">{{ v.plan || '' }}@if (!v.no_expiry) { · {{ 'svc.until' | t }} {{ i18n.day(v.next_expiry) }} ({{ daysLeft(v.next_expiry) }}) }</div> }
                  @else if (v.last_expiry && v.service !== 'none') { <div class="text-xs opacity-60 mt-0.5">{{ 'svc.ended' | t }} {{ i18n.day(v.last_expiry) }}</div> }
                }
              </td>
              <td><span class="badge badge-outline">{{ 'stage.' + c.pipeline_stage | t }}</span></td>
              <td><span class="badge" [class]="c.state === 'activo' ? 'badge-success' : c.state === 'bloqueado' ? 'badge-error' : c.state === 'suspendido' ? 'badge-warning' : 'badge-ghost'">{{ 'cstate.' + c.state | t }}</span></td>
              <td>@for (t of c.tags; track t) { <span class="badge badge-sm me-1">{{ t }}</span> }</td>
              <td class="text-sm">{{ c.whatsapp || '—' }}</td>
              <td class="whitespace-nowrap text-sm">@if (ses()[c.id]; as x) {
                <span class="badge badge-sm" [class]="x.online ? 'badge-success' : 'badge-ghost'" [title]="'ses.last' | t">{{ x.online ? '● ' : '' }}{{ x.sessions }}</span>
                @if (auth.can('clients', 'update')) { <button class="btn btn-ghost btn-xs" [title]="'ses.closeClient' | t" (click)="$event.stopPropagation(); closeClient(c)">🔌</button> }
              } @else { <span class="opacity-40">—</span> }</td>
            </tr>
          } @empty { <tr><td [attr.colspan]="bulk() ? 8 : 7" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (req(); as r) {
      <div class="modal modal-open" (click)="req.set(null)"><div class="modal-box max-w-md" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-1">⚙ {{ 'req.title' | t }}</h3>
        <p class="text-sm opacity-70 mb-3">{{ 'req.help' | t }}</p>
        <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-primary" [(ngModel)]="r.s.email" /><span class="label-text">📧 {{ 'req.email' | t }}</span></label>
        <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-primary" [(ngModel)]="r.s.telegram" [disabled]="!r.available.telegram" /><span class="label-text">✈️ Telegram @if (!r.available.telegram) { <span class="opacity-60 text-xs">({{ 'req.noBot' | t }})</span> }</span></label>
        <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-primary" [(ngModel)]="r.s.whatsapp" /><span class="label-text">💬 WhatsApp</span></label>
        <div class="divider my-1"></div>
        <div class="font-semibold text-sm">{{ 'req.rule' | t }}</div>
        @for (k of ruleKeys; track k) {
          <label class="label cursor-pointer justify-start gap-3 items-start"><input type="radio" class="radio radio-primary radio-sm mt-1" name="rule" [value]="k" [(ngModel)]="r.s.rule" /><span class="label-text">{{ 'req.rule.' + k | t }}</span></label>
        }
        <label class="form-control mt-2"><span class="label-text">🎁 {{ 'req.bonus' | t }}</span>
          <input class="input input-bordered input-sm w-28" type="number" min="0" max="30" [(ngModel)]="r.s.bonus_days" />
          <span class="label-text-alt opacity-70 mt-1">{{ 'req.bonusHelp' | t }}</span></label>
        <div class="modal-action"><button class="btn" (click)="req.set(null)">{{ 'common.close' | t }}</button><button class="btn btn-primary" (click)="saveReq(r.s)">{{ 'common.save' | t }}</button></div>
      </div></div>
    }

    @if (modal()) {
      <div class="modal modal-open" (click)="close()"><div class="modal-box max-w-3xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ id() ? form.name : ('clients.new' | t) }}</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'common.name' | t }}</span><input class="input input-bordered" [(ngModel)]="form.name" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">{{ 'common.email' | t }}</span><input class="input input-bordered" type="email" [(ngModel)]="form.email" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">{{ 'clients.whatsapp' | t }}</span><input class="input input-bordered" placeholder="+51987654321" [(ngModel)]="form.whatsapp" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">{{ 'clients.telegram' | t }}</span><input class="input input-bordered" [(ngModel)]="form.telegram_id" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">{{ 'common.country' | t }} (PE, RU…)</span><input class="input input-bordered" maxlength="2" [(ngModel)]="form.country" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">{{ 'common.language' | t }}</span><select class="select select-bordered" [(ngModel)]="form.lang" [disabled]="!canEdit()"><option value="">—</option>@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'clients.source' | t }}</span><select class="select select-bordered" [(ngModel)]="form.source" [disabled]="!canEdit()"><option value="">—</option>@for (s of sources; track s) { <option [value]="s">{{ 'source.' + s | t }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'clients.stage' | t }}</span><select class="select select-bordered" [(ngModel)]="form.pipeline_stage" [disabled]="!canEdit()">@for (s of stages; track s) { <option [value]="s">{{ 'stage.' + s | t }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'clients.state' | t }}</span><select class="select select-bordered" [(ngModel)]="form.state" [disabled]="!canEdit()">@for (s of states; track s) { <option [value]="s">{{ 'cstate.' + s | t }}</option> }</select></label>
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'common.tags' | t }} ({{ 'clients.tagsHint' | t }})</span><input class="input input-bordered" [(ngModel)]="form.tags" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">💬 {{ 'cx.channel' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="form.preferred_channel" [disabled]="!canEdit()"><option value="">—</option>@for (c of channels; track c) { <option [value]="c">{{ 'cx.ch.' + c | t }}</option> }</select></label>
          <label class="form-control"><span class="label-text">📱 {{ 'cx.device' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="form.main_device" [disabled]="!canEdit()"><option value="">—</option>@for (d of devices; track d) { <option [value]="d">{{ 'cx.dev.' + d | t }}</option> }</select></label>
          <label class="form-control sm:col-span-2"><span class="label-text">🕒 {{ 'cx.tz' | t }}</span>
            <input class="input input-bordered" list="tz-list" [placeholder]="'cx.tzPh' | t" [(ngModel)]="form.timezone" [disabled]="!canEdit()" />
            <datalist id="tz-list">@for (z of zones; track z) { <option [value]="z"></option> }</datalist></label>
        </div>

        <div class="mt-4 p-3 rounded-box bg-base-200 space-y-2">
          <div class="font-semibold text-sm">✅ {{ 'cx.consents' | t }}</div>
          <label class="flex gap-2 items-center text-sm cursor-pointer"><input type="checkbox" class="checkbox checkbox-sm checkbox-primary" [(ngModel)]="form.terms_accepted" [disabled]="!canEdit()" />
            <span>{{ 'cx.terms' | t }} @if (form.terms_at) { <span class="opacity-60 text-xs">({{ i18n.date(form.terms_at) }}@if (form.terms_via) { · {{ form.terms_via }} })</span> }</span></label>
          <label class="flex gap-2 items-center text-sm cursor-pointer"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="form.marketing" [disabled]="!canEdit()" />
            <span>{{ 'cx.marketing' | t }} @if (form.marketing_at) { <span class="opacity-60 text-xs">({{ i18n.date(form.marketing_at) }}@if (form.marketing_via) { · {{ form.marketing_via }} })</span> }</span></label>
        </div>

        <details class="mt-3 p-3 rounded-box bg-base-200" [open]="!!form.doc_type">
          <summary class="cursor-pointer font-semibold text-sm">🧾 {{ 'cx.billing' | t }}</summary>
          <p class="text-xs opacity-70 mt-1">{{ 'cx.billingHint' | t }}</p>
          <div class="grid gap-3 sm:grid-cols-2 mt-2">
            <label class="form-control"><span class="label-text">{{ 'cx.docType' | t }}</span>
              <select class="select select-bordered select-sm" [(ngModel)]="form.doc_type" [disabled]="!canEdit()"><option value="">—</option>@for (d of docTypes; track d) { <option [value]="d">{{ 'cx.doc.' + d | t }}</option> }</select></label>
            <label class="form-control"><span class="label-text">{{ 'cx.docNumber' | t }}</span><input class="input input-bordered input-sm font-mono" maxlength="15" [(ngModel)]="form.doc_number" [disabled]="!canEdit() || !form.doc_type" /></label>
            <label class="form-control sm:col-span-2"><span class="label-text">{{ 'cx.legalName' | t }}</span><input class="input input-bordered input-sm" maxlength="150" [(ngModel)]="form.legal_name" [disabled]="!canEdit() || !form.doc_type" /></label>
            <label class="form-control sm:col-span-2"><span class="label-text">{{ 'cx.address' | t }}</span><input class="input input-bordered input-sm" maxlength="200" [(ngModel)]="form.address" [disabled]="!canEdit() || !form.doc_type" /></label>
          </div>
        </details>
        @if (!id() && auth.can('clients', 'update')) {
          <label class="flex gap-3 items-start mt-4 p-3 rounded-box bg-base-200 cursor-pointer">
            <input type="checkbox" class="checkbox checkbox-primary checkbox-sm mt-0.5" [(ngModel)]="createAccess" />
            <span><span class="font-medium">🔐 {{ 'pa.createOnSave' | t }}</span><br /><span class="text-xs opacity-70">{{ 'pa.createHint' | t }}</span></span>
          </label>
        }
        @if (id()) {
          <h4 class="font-semibold mt-5 mb-2">{{ 'clients.notes' | t }}</h4>
          <ul class="space-y-1 text-sm max-h-40 overflow-auto">@for (n of notes(); track $index) { <li class="bg-base-200 rounded p-2"><span class="opacity-60 text-xs">{{ i18n.date(n.createdAt) }}</span><br />{{ n.text }}</li> }</ul>
          @if (canEdit()) { <div class="flex gap-2 mt-2"><input class="input input-bordered input-sm grow" [placeholder]="'clients.notePlaceholder' | t" [(ngModel)]="note" maxlength="1000" /><button class="btn btn-sm" (click)="addNote()" [disabled]="!note.trim()">{{ 'clients.addNote' | t }}</button></div> }
          <h4 class="font-semibold mt-5 mb-2">{{ 'clients.subs' | t }}</h4>
          <ul class="text-sm">@for (s of subs(); track s.id) { <li class="flex gap-2 items-center"><span class="badge" [class]="s.status === 'active' ? 'badge-success' : 'badge-warning'">{{ 'status.' + s.status | t }}</span> {{ s.label || s.id.slice(0, 8) }} · {{ i18n.day(s.expires_at) }}</li> } @empty { <li class="opacity-60">—</li> }</ul>
        }
        <div class="modal-action">
          <button class="btn" (click)="close()">{{ 'common.close' | t }}</button>
          @if (canEdit()) { <button class="btn btn-primary" (click)="save()" [disabled]="!form.name.trim()">{{ 'common.save' | t }}</button> }
        </div>
      </div></div>
    }
    @if (access(); as a) { <app-portal-access [clientId]="a.id" [name]="a.name" [auto]="a.auto" (closed)="access.set(null)" /> }`,
})
export class Clients implements OnInit, OnDestroy {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS; stages = STAGES; states = STATES; sources = SOURCES;
  list = signal<any[]>([]); modal = signal(false); id = signal(''); notes = signal<any[]>([]); subs = signal<any[]>([]);
  erased = false; sel = new Set<string>();
  req = signal<any>(null);
  async openReq() { const r = await this.act.run(() => this.api.get('/api/portal-contacts-settings')); if (r) this.req.set({ s: { ...r.settings }, available: r.available }); }
  async saveReq(s: any) { const r = await this.act.run(() => this.api.put('/api/portal-contacts-settings', { ...s, bonus_days: Number(s.bonus_days) || 0 }), 'common.saved'); if (r) this.req.set(null); }
  ses = signal<Record<string, any>>({}); onlyIn = false; private timer: any = null;
  inCount = () => Object.keys(this.ses()).length;
  rows = () => this.list().filter((c) => (!this.onlyIn || this.ses()[c.id]) && (!this.svcF || this.svcMatch(c, this.svcF)) && (!this.emailOnlyF || c.contact_pref === 'email_only'));
  // Clientes que eligieron «No uso Telegram ni WhatsApp» en mivpn: solo se les puede avisar por correo.
  emailOnlyF = false; emailOnlyCount = () => this.list().filter((c) => c.contact_pref === 'email_only').length;
  ruleKeys = ['one_or_email', 'one', 'both'];
  // Servicio de cada cliente: con VPN vigente, en gracia, vencido, suspendido o sin suscripción.
  svcF = ''; svcKeys = ['with', 'grace', 'expired', 'suspended', 'none'];
  svcIcon: Record<string, string> = { with: '🟢', active: '🟢', grace: '🟡', expired: '🔴', suspended: '⏸', none: '⚪' };
  svcCls: Record<string, string> = { active: 'badge-success', grace: 'badge-warning', expired: 'badge-error', suspended: 'badge-neutral', none: 'badge-ghost' };
  svcMatch = (c: any, k: string) => (k === 'with' ? (c.svc?.live || 0) > 0 : c.svc?.service === k);
  svcCount = (k: string) => this.list().filter((c) => this.svcMatch(c, k)).length;
  daysLeft = (v: string) => { const d = Math.ceil((new Date(v).getTime() - Date.now()) / 864e5); return d >= 0 ? this.i18n.t('svc.inDays').replace('{n}', String(d)) : this.i18n.t('svc.agoDays').replace('{n}', String(-d)); };
  async loadSessions() { try { this.ses.set((await this.api.get('/api/client-sessions')).clients || {}); } catch { /* sin permiso o sin red */ } }
  async closeClient(c: any) {
    if (!confirm(this.i18n.t('ses.closeClientAsk').replace('{name}', c.name))) return;
    const r = await this.act.run(() => this.api.post(`/api/clients/${c.id}/sessions/close`, {}), 'ses.closed');
    if (r) this.loadSessions();
  }
  async closeEveryone() {
    const w = prompt(this.i18n.t('ses.closeAllAsk').replace('{n}', String(this.inCount())));
    if (w == null) return;
    const r = await this.act.run(() => this.api.post('/api/client-sessions/close-all', { confirm: w.trim().toUpperCase() }));
    if (r) { alert(this.i18n.t('ses.closedAll').replace('{s}', String(r.sessions)).replace('{c}', String(r.clients))); this.loadSessions(); }
  }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); }
  bulk = () => this.auth.can('clients', 'delete') && !this.erased;
  tn = (k: string, n: number) => this.i18n.t(k).replace('{n}', String(n));
  toggle(id: string) { this.sel.has(id) ? this.sel.delete(id) : this.sel.add(id); this.sel = new Set(this.sel); }
  toggleAll(e: Event) { this.sel = (e.target as HTMLInputElement).checked ? new Set(this.list().map((c) => c.id)) : new Set(); }
  // Solo se eliminan los que no tienen historial; el resto se salta y se avisa (para esos: «Borrar datos personales» en su ficha).
  async bulkDelete() {
    if (!confirm(this.tn('del.bulkAsk', this.sel.size))) return;
    const r = await this.act.run(() => this.api.post('/api/clients/bulk-delete', { ids: [...this.sel] }));
    if (!r) return;
    alert(this.tn('del.bulkDone', r.deleted) + (r.skipped.length ? '\n' + this.tn('del.bulkSkipped', r.skipped.length) : ''));
    this.sel = new Set(); this.load();
  }
  q = ''; stage = ''; state = ''; note = ''; form: any = EMPTY(); createAccess = true;
  access = signal<{ id: string; name: string; auto: PortalAccessAuto | null } | null>(null);
  canEdit = () => (this.id() ? this.auth.can('clients', 'update') : this.auth.can('clients', 'create'));

  private route = inject(ActivatedRoute); private router = inject(Router);
  ngOnInit() {
    this.load(); this.loadSessions();
    this.timer = setInterval(() => this.loadSessions(), 30000); // quién está dentro, casi en vivo
    const edit = this.route.snapshot.queryParamMap.get('edit'); // desde la ficha 360°: «Editar ficha»
    if (edit) this.open(edit);
  }
  // Al hacer clic en un cliente se abre su ficha completa (perfil, suscripciones, pagos, chat, actividad, notas).
  detail(id: string) { this.router.navigate(['/clients', id]); }
  channels = ['telegram', 'whatsapp', 'email']; devices = ['ios', 'android', 'windows', 'macos', 'linux', 'androidtv', 'appletv', 'other']; docTypes = ['DNI', 'RUC', 'CE', 'PAS'];
  zones: string[] = (() => { try { return (Intl as any).supportedValuesOf('timeZone'); } catch { return ['America/Lima', 'Europe/Moscow', 'Asia/Novosibirsk', 'Asia/Vladivostok']; } })();
  async load() {
    const r = await this.act.run(() => this.api.get('/api/clients', { q: this.q, stage: this.stage, state: this.state, erased: this.erased ? '1' : undefined }));
    if (r) this.list.set(r.clients);
  }
  async open(id?: string) {
    this.form = EMPTY(); this.createAccess = true; this.notes.set([]); this.subs.set([]); this.id.set(id || '');
    if (id) {
      const r = await this.act.run(() => this.api.get(`/api/clients/${id}`));
      if (!r) return;
      this.fill(r.client); this.subs.set(r.subscriptions);
    }
    this.modal.set(true);
  }
  private fill(c: any) {
    const b = c.billing || {};
    this.form = { name: c.name, email: c.email || '', whatsapp: c.whatsapp || '', telegram_id: c.telegram_id ?? '', country: c.country || '', lang: c.lang || '', tags: (c.tags || []).join(', '), pipeline_stage: c.pipeline_stage, source: c.source || '', state: c.state,
      preferred_channel: c.preferred_channel || '', main_device: c.main_device || '', timezone: c.timezone || '',
      terms_accepted: !!c.terms_accepted_at, terms_at: c.terms_accepted_at || null, terms_via: c.terms_via || '',
      marketing: !c.marketing_opt_out, marketing_at: c.marketing_opt_out_at || null, marketing_via: c.marketing_opt_out_via || '',
      doc_type: b.doc_type || '', doc_number: b.doc_number || '', legal_name: b.legal_name || '', address: b.address || '' };
    this.notes.set(c.notes || []);
  }
  close() { this.modal.set(false); }
  private body() {
    const f = this.form;
    const { terms_at, terms_via, marketing_at, marketing_via, doc_type, doc_number, legal_name, address, ...rest } = f;
    return { ...rest, name: f.name.trim(), telegram_id: String(f.telegram_id).trim() === '' ? null : f.telegram_id, tags: String(f.tags).split(',').map((x: string) => x.trim()).filter(Boolean),
      timezone: String(f.timezone || '').trim(), terms_accepted: !!f.terms_accepted, marketing: !!f.marketing,
      billing: doc_type ? { doc_type, doc_number: String(doc_number || '').trim(), legal_name: String(legal_name || '').trim(), address: String(address || '').trim() } : null };
  }
  async save() {
    const creating = !this.id();
    const r: any = await this.act.run(() => (this.id() ? this.api.patch(`/api/clients/${this.id()}`, this.body()) : this.api.post('/api/clients', this.body())), 'common.saved');
    if (!r) return;
    this.close(); this.load();
    // Alta con acceso web: se crea su clave temporal y se le envía al momento por lo que tenga (Telegram, WhatsApp, correo).
    if (creating && this.createAccess && this.auth.can('clients', 'update')) this.access.set({ id: r.client.id, name: r.client.name, auto: { mode: 'password', channels: ['telegram', 'whatsapp', 'email'] } });
  }
  async addNote() {
    const r = await this.act.run(() => this.api.post(`/api/clients/${this.id()}/notes`, { text: this.note }));
    if (r) { this.note = ''; this.notes.set(r.client.notes || []); }
  }
}

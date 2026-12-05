import { Component, OnInit, inject, signal } from '@angular/core';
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
const EMPTY = () => ({ name: '', email: '', whatsapp: '', telegram_id: '', country: '', lang: '', tags: '', pipeline_stage: 'lead', source: '', state: 'pendiente' });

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
    </div>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table">
        <thead><tr><th>{{ 'common.name' | t }}</th><th>{{ 'clients.stage' | t }}</th><th>{{ 'clients.state' | t }}</th><th>{{ 'common.tags' | t }}</th><th>{{ 'clients.whatsapp' | t }}</th></tr></thead>
        <tbody>
          @for (c of list(); track c.id) {
            <tr class="hover cursor-pointer" (click)="detail(c.id)">
              <td><div class="font-medium">{{ c.name }}</div><div class="text-xs opacity-60">{{ c.email }}</div></td>
              <td><span class="badge badge-outline">{{ 'stage.' + c.pipeline_stage | t }}</span></td>
              <td><span class="badge" [class]="c.state === 'activo' ? 'badge-success' : c.state === 'bloqueado' ? 'badge-error' : c.state === 'suspendido' ? 'badge-warning' : 'badge-ghost'">{{ 'cstate.' + c.state | t }}</span></td>
              <td>@for (t of c.tags; track t) { <span class="badge badge-sm me-1">{{ t }}</span> }</td>
              <td class="text-sm">{{ c.whatsapp || '—' }}</td>
            </tr>
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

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
        </div>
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
export class Clients implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS; stages = STAGES; states = STATES; sources = SOURCES;
  list = signal<any[]>([]); modal = signal(false); id = signal(''); notes = signal<any[]>([]); subs = signal<any[]>([]);
  q = ''; stage = ''; state = ''; note = ''; form: any = EMPTY(); createAccess = true;
  access = signal<{ id: string; name: string; auto: PortalAccessAuto | null } | null>(null);
  canEdit = () => (this.id() ? this.auth.can('clients', 'update') : this.auth.can('clients', 'create'));

  private route = inject(ActivatedRoute); private router = inject(Router);
  ngOnInit() {
    this.load();
    const edit = this.route.snapshot.queryParamMap.get('edit'); // desde la ficha 360°: «Editar ficha»
    if (edit) this.open(edit);
  }
  // Al hacer clic en un cliente se abre su ficha completa (perfil, suscripciones, pagos, chat, actividad, notas).
  detail(id: string) { this.router.navigate(['/clients', id]); }
  async load() {
    const r = await this.act.run(() => this.api.get('/api/clients', { q: this.q, stage: this.stage, state: this.state }));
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
    this.form = { name: c.name, email: c.email || '', whatsapp: c.whatsapp || '', telegram_id: c.telegram_id ?? '', country: c.country || '', lang: c.lang || '', tags: (c.tags || []).join(', '), pipeline_stage: c.pipeline_stage, source: c.source || '', state: c.state };
    this.notes.set(c.notes || []);
  }
  close() { this.modal.set(false); }
  private body() {
    const f = this.form;
    return { ...f, name: f.name.trim(), telegram_id: String(f.telegram_id).trim() === '' ? null : f.telegram_id, tags: String(f.tags).split(',').map((x: string) => x.trim()).filter(Boolean) };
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

import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';
import { RichEditor, RICH } from '../shared/rich-editor';
import { MsgPreview } from '../shared/msg-preview';

const SAMPLE = `${RICH}<h2>¡Hola, {label}!</h2><p>Así se verán tus avisos, campañas y correos: con tu logo, tus colores y tu firma.</p><p>Tu VPN vence el <b>{date}</b>.</p><p><a class="btn" href="{url}">Renovar ahora</a></p>`;

// ✉️ Mensajes: diseño y firma de todos los mensajes (correo, Telegram, WhatsApp) y las plantillas de los avisos,
// editables como en un documento (con vista previa por canal, «enviarme una prueba», historial y restaurar).
@Component({
  selector: 'app-messages',
  imports: [FormsModule, TPipe, RichEditor, MsgPreview],
  template: `
    <h1 class="text-2xl font-bold mb-1">✉️ {{ 'nav.msgDesign' | t }}</h1>
    <p class="text-sm opacity-70 mb-4">{{ 'md.help' | t }}</p>
    <div class="tabs tabs-boxed w-fit mb-4">
      <a class="tab" [class.tab-active]="tab() === 'design'" (click)="tab.set('design'); previewDesign()">🎨 {{ 'md.design' | t }}</a>
      <a class="tab" [class.tab-active]="tab() === 'tpl'" (click)="tab.set('tpl')">📝 {{ 'md.templates' | t }}</a>
    </div>

    @if (tab() === 'design' && d(); as s) {
      <div class="grid gap-4 xl:grid-cols-2">
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <div class="flex items-center gap-2"><span class="text-sm opacity-70">{{ 'common.language' | t }}</span>
            <div class="join">@for (l of langs; track l.code) { <button type="button" class="btn btn-xs join-item" [class.btn-primary]="dl() === l.code" (click)="dl.set(l.code); previewDesign()">{{ l.code.toUpperCase() }}</button> }</div>
          </div>
          <label class="form-control"><span class="label-text">✍️ {{ 'md.signOff' | t }}</span>
            <input class="input input-bordered input-sm" maxlength="120" [placeholder]="'md.signOffPh' | t" [ngModel]="s.sign_off[dl()] || ''" (ngModelChange)="s.sign_off[dl()] = $event; previewDesign()" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">📄 {{ 'md.footer' | t }}</span>
            <textarea class="textarea textarea-bordered textarea-sm" rows="2" maxlength="400" [placeholder]="'md.footerPh' | t" [ngModel]="s.footer[dl()] || ''" (ngModelChange)="s.footer[dl()] = $event; previewDesign()" [disabled]="!canEdit()"></textarea></label>
          <div class="divider my-0"></div>
          <div class="font-semibold text-sm">🔗 {{ 'md.links' | t }}</div>
          <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-sm" [ngModel]="s.links === null" (ngModelChange)="s.links = $event ? null : autoLinks(); previewDesign()" [disabled]="!canEdit()" /><span class="label-text">{{ 'md.linksAuto' | t }}</span></label>
          @if (s.links !== null) {
            @for (l of s.links; track $index; let i = $index) {
              <div class="flex gap-2">
                <input class="input input-bordered input-sm w-36" maxlength="40" [placeholder]="'md.linkLabel' | t" [(ngModel)]="l.label" (ngModelChange)="previewDesign()" [disabled]="!canEdit()" />
                <input class="input input-bordered input-sm grow" maxlength="300" placeholder="https://…" [(ngModel)]="l.url" (ngModelChange)="previewDesign()" [disabled]="!canEdit()" />
                <button type="button" class="btn btn-sm btn-ghost" (click)="s.links.splice(i, 1); previewDesign()" [disabled]="!canEdit()">✕</button>
              </div>
            }
            @if (s.links.length < 6) { <button type="button" class="btn btn-sm btn-outline w-fit" (click)="s.links.push({ label: '', url: 'https://' })" [disabled]="!canEdit()">＋ {{ 'md.addLink' | t }}</button> }
          }
          <div class="divider my-0"></div>
          <div class="flex flex-wrap items-center gap-3">
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="checkbox checkbox-sm" [ngModel]="!s.color" (ngModelChange)="s.color = $event ? '' : '#2a2060'; previewDesign()" [disabled]="!canEdit()" /><span class="label-text">{{ 'md.colorTheme' | t }}</span></label>
            @if (s.color) { <input type="color" class="w-10 h-8 rounded" [(ngModel)]="s.color" (ngModelChange)="previewDesign()" [disabled]="!canEdit()" /> }
          </div>
          <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-sm toggle-primary" [(ngModel)]="s.show_logo" (ngModelChange)="previewDesign()" [disabled]="!canEdit()" /><span class="label-text">{{ 'md.showLogo' | t }}</span></label>
          <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-sm toggle-primary" [(ngModel)]="s.chat_signature" (ngModelChange)="previewDesign()" [disabled]="!canEdit()" /><span class="label-text">{{ 'md.chatSignature' | t }}</span></label>
          <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-sm toggle-primary" [(ngModel)]="s.chat_image" (ngModelChange)="previewDesign()" [disabled]="!canEdit()" /><span class="label-text">{{ 'md.chatImage' | t }}</span></label>
          <p class="text-xs opacity-60">{{ 'md.brandNote' | t }}</p>
          @if (canEdit()) { <div class="flex justify-end"><button class="btn btn-primary btn-sm" (click)="saveDesign()">{{ 'common.save' | t }}</button></div> }
        </div></div>
        <div class="card bg-base-100 shadow"><div class="card-body"><app-msg-preview [p]="dp()" /></div></div>
      </div>
    }

    @if (tab() === 'tpl') {
      <div class="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <div class="card bg-base-100 shadow h-fit"><div class="card-body p-3 gap-1">
          @for (g of groups; track g) {
            <div class="text-xs font-semibold uppercase opacity-60 mt-2">{{ 'md.g.' + g | t }}</div>
            @for (x of byGroup(g); track x.id) {
              <button type="button" class="btn btn-sm btn-ghost justify-start text-left h-auto py-1 font-normal" [class.btn-active]="cur()?.id === x.id" (click)="open(x.id, lang())">
                <span class="grow">{{ x.title }}</span>@if (x.edited.length) { <span class="badge badge-primary badge-xs" [title]="x.edited.join(', ')">✏️ {{ x.edited.length }}</span> }
              </button>
            }
          }
        </div></div>
        @if (cur(); as c) {
          <div class="grid gap-4">
            <div class="card bg-base-100 shadow"><div class="card-body gap-3">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="font-bold text-lg grow">{{ c.title }} @if (c.edited) { <span class="badge badge-primary badge-sm">{{ 'md.edited' | t }}</span> } @else { <span class="badge badge-ghost badge-sm">{{ 'md.original' | t }}</span> }</h2>
                <div class="join">@for (l of langs; track l.code) { <button type="button" class="btn btn-xs join-item" [class.btn-primary]="lang() === l.code" (click)="open(c.id, l.code)">{{ l.code.toUpperCase() }}@if (editedIn(c.id, l.code)) { ✏️ }</button> }</div>
              </div>
              @if (c.has_subject) {
                <label class="form-control"><span class="label-text">{{ 'mp.subject' | t }} @if (c.shared_subject) { <span class="opacity-60 text-xs">({{ 'md.sharedSubject' | t }})</span> }</span>
                  <input class="input input-bordered input-sm" maxlength="150" [(ngModel)]="subject" (ngModelChange)="schedulePreview()" [disabled]="!canEdit()" /></label>
              }
              <app-rich-editor [value]="body" (valueChange)="body = $event; schedulePreview()" [vars]="c.vars" [disabled]="!canEdit()" />
              <p class="text-xs opacity-60">{{ 'md.varsHelp' | t }}</p>
              @if (canEdit()) {
                <div class="flex flex-wrap gap-2">
                  <button class="btn btn-primary btn-sm" (click)="saveTpl()">💾 {{ 'common.save' | t }}</button>
                  <button class="btn btn-sm btn-outline" (click)="sendTest()">🧪 {{ 'md.test' | t }}</button>
                  @if (lang() !== 'es') { <button class="btn btn-sm btn-ghost" (click)="copyEs()">📋 {{ 'md.copyEs' | t }}</button> }
                  <span class="grow"></span>
                  @if (c.history.length) {
                    <select class="select select-bordered select-sm" (change)="restoreVersion($any($event.target).value); $any($event.target).value = ''">
                      <option value="">🕘 {{ 'md.history' | t }}</option>
                      @for (h of c.history; track h.i) { <option [value]="h.i">{{ i18n.date(h.at) }}@if (h.by) { · {{ h.by }} }</option> }
                    </select>
                  }
                  @if (c.edited) { <button class="btn btn-sm btn-ghost text-error" (click)="restoreOriginal()">↺ {{ 'md.restore' | t }}</button> }
                </div>
              }
            </div></div>
            <div class="card bg-base-100 shadow"><div class="card-body"><app-msg-preview [p]="tp()" /></div></div>
          </div>
        } @else { <div class="opacity-60 text-sm p-6">{{ 'md.pick' | t }}</div> }
      </div>
    }`,
})
export class Messages implements OnInit {
  private api = inject(Api); private act = inject(Act); private auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS; groups = ['expiry', 'payments', 'changes', 'account'];
  tab = signal<'design' | 'tpl'>('design');
  d = signal<any>(null); dl = signal(this.i18n.lang() as string || 'es'); dp = signal<any>(null);
  list = signal<any[]>([]); cur = signal<any>(null); lang = signal('es'); tp = signal<any>(null);
  body = ''; subject = '';
  private t1: any = null; private t2: any = null;
  canEdit = () => this.auth.can('settings/brand', 'update');

  async ngOnInit() {
    const r: any = await this.act.run(() => this.api.get('/api/msg-design/brand'));
    if (r) { this.d.set({ ...r.settings, sign_off: { ...r.settings.sign_off }, footer: { ...r.settings.footer }, links: r.settings.links ? r.settings.links.map((x: any) => ({ ...x })) : null }); this.previewDesign(); }
    await this.loadList();
  }
  async loadList() { const r: any = await this.act.run(() => this.api.get('/api/msg-design/templates')); if (r) this.list.set(r.templates); }
  byGroup = (g: string) => this.list().filter((x) => x.group === g);
  editedIn = (id: string, l: string) => (this.list().find((x) => x.id === id)?.edited || []).includes(l);
  autoLinks = () => [{ label: 'Soporte', url: 'https://' }];

  // ---- Diseño ----
  previewDesign() {
    clearTimeout(this.t1);
    this.t1 = setTimeout(async () => {
      const s = this.d(); if (!s) return;
      try { this.dp.set(await this.api.post('/api/msg-design/preview', { body: SAMPLE, subject: 'Tu VPN vence el {date}', lang: this.dl(), brand: this.cleanBrand(s) })); } catch { /* datos a medio escribir */ }
    }, 400);
  }
  private cleanBrand(s: any) { return { ...s, links: s.links === null ? null : s.links.filter((l: any) => l.label && /^(https?:|mailto:|tg:)/i.test(l.url) && l.url.length > 9) }; }
  async saveDesign() { const s = this.d(); const r: any = await this.act.run(() => this.api.put('/api/msg-design/brand', this.cleanBrand(s)), 'common.saved'); if (r) this.previewDesign(); }

  // ---- Plantillas ----
  async open(id: string, lang: string) {
    const r: any = await this.act.run(() => this.api.get(`/api/msg-design/templates/${id}/${lang}`));
    if (!r) return;
    this.lang.set(lang); this.cur.set(r); this.body = RICH + r.body; this.subject = r.subject || ''; this.schedulePreview(0);
  }
  schedulePreview(ms = 600) {
    clearTimeout(this.t2);
    this.t2 = setTimeout(async () => { try { this.tp.set(await this.api.post('/api/msg-design/preview', { body: this.body, subject: this.subject, lang: this.lang() })); } catch { /* */ } }, ms);
  }
  async saveTpl() {
    const c = this.cur(); if (!c) return;
    const r: any = await this.act.run(() => this.api.put(`/api/msg-design/templates/${c.id}/${this.lang()}`, { body: this.body, subject: this.subject }), 'common.saved');
    if (r) { this.cur.set(r); await this.loadList(); }
  }
  async sendTest() {
    const r: any = await this.act.run(() => this.api.post('/api/msg-design/test', { body: this.body, subject: this.subject, lang: this.lang() }));
    if (r) alert(`${this.i18n.t('md.testSent')} ${r.sent.map((x: any) => `${x.channel} (${x.to})`).join(', ')}`);
  }
  async copyEs() {
    const c = this.cur(); if (!c) return;
    const r: any = await this.act.run(() => this.api.get(`/api/msg-design/templates/${c.id}/es`));
    if (r) { this.body = RICH + r.body; this.subject = r.subject || this.subject; this.schedulePreview(0); }
  }
  async restoreOriginal() {
    const c = this.cur(); if (!c || !confirm(this.i18n.t('md.restoreQ'))) return;
    const r: any = await this.act.run(() => this.api.post(`/api/msg-design/templates/${c.id}/${this.lang()}/restore`, {}), 'common.saved');
    if (r) { this.cur.set(r); this.body = RICH + r.body; this.subject = r.subject || ''; this.schedulePreview(0); await this.loadList(); }
  }
  async restoreVersion(v: string) {
    const c = this.cur(); if (!c || v === '') return;
    const r: any = await this.act.run(() => this.api.post(`/api/msg-design/templates/${c.id}/${this.lang()}/restore`, { version: Number(v) }), 'common.saved');
    if (r) { this.cur.set(r); this.body = RICH + r.body; this.subject = r.subject || ''; this.schedulePreview(0); await this.loadList(); }
  }
}

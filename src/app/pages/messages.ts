import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';
import { RichEditor, RICH } from '../shared/rich-editor';
import { MsgPreview } from '../shared/msg-preview';
import { BrandInfo } from '../core/brand';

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
      <a class="tab" [class.tab-active]="tab() === 'bots'" (click)="tab.set('bots'); loadBots()">🤖 {{ 'bp.tab' | t }}</a>
    </div>

    @if (tab() === 'bots' && bp(); as b) {
      <p class="text-sm opacity-70 mb-3">{{ 'bp.help' | t }}</p>
      <div class="grid gap-4 xl:grid-cols-2">
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <div class="flex items-center gap-2"><h2 class="font-bold text-lg grow">✈️ Telegram</h2>
            @if (bs()?.telegram?.status === 'connected') { <span class="badge badge-success">@{{ bs().telegram.me?.username }}</span> } @else { <span class="badge badge-ghost">{{ bs()?.telegram?.status || '—' }}</span> }</div>
          <div class="flex items-center gap-4">
            <div class="avatar"><div class="w-20 rounded-full bg-base-200">@if (b.telegram.photo) { <img [src]="'/api/msg-assets/' + b.telegram.photo" alt="" /> }</div></div>
            @if (canEdit()) { <div class="grid gap-1">
              <label class="btn btn-sm btn-outline" [class.btn-disabled]="busy()">📷 {{ 'bp.upload' | t }}<input type="file" class="hidden" accept="image/*" (change)="photoFile('telegram', $event)" /></label>
              @if (brand.b().logo_url) { <button type="button" class="btn btn-sm btn-ghost" [disabled]="busy()" (click)="photoLogo('telegram')">🎨 {{ 'bp.useLogo' | t }}</button> }
            </div> }
          </div>
          <div class="join">@for (l of langs; track l.code) { <button type="button" class="btn btn-xs join-item" [class.btn-primary]="bl() === l.code" (click)="bl.set(l.code)">{{ l.code.toUpperCase() }}@if (b.telegram.name[l.code] || b.telegram.about[l.code] || b.telegram.short[l.code]) { ✏️ }</button> }</div>
          <label class="form-control"><span class="label-text">{{ 'bp.name' | t }} <span class="opacity-50">({{ (b.telegram.name[bl()] || '').length }}/64)</span></span>
            <input class="input input-bordered input-sm" maxlength="64" [placeholder]="'bp.namePh' | t" [(ngModel)]="b.telegram.name[bl()]" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">{{ 'bp.short' | t }} <span class="opacity-50">({{ (b.telegram.short[bl()] || '').length }}/120)</span></span>
            <input class="input input-bordered input-sm" maxlength="120" [placeholder]="'bp.defaultPh' | t" [(ngModel)]="b.telegram.short[bl()]" [disabled]="!canEdit()" /></label>
          <label class="form-control"><span class="label-text">{{ 'bp.about' | t }} <span class="opacity-50">({{ (b.telegram.about[bl()] || '').length }}/512)</span></span>
            <textarea class="textarea textarea-bordered textarea-sm" rows="5" maxlength="512" [placeholder]="'bp.defaultPh' | t" [(ngModel)]="b.telegram.about[bl()]" [disabled]="!canEdit()"></textarea></label>
          <p class="text-xs opacity-60">{{ 'bp.tgNote' | t }}</p>
          @if (b.applied?.telegram; as a) { <div class="text-xs" [class.text-success]="a.ok" [class.text-warning]="!a.ok">{{ a.ok ? '✓' : '⚠️' }} {{ 'bp.applied' | t }} v{{ a.version }} · {{ i18n.date(a.at) }}@if (a.version < b.version) { · ⏳ {{ 'bp.pending' | t }} }@for (e of a.errors; track $index) { <div>{{ e }}</div> }</div> }
          @else if (b.version) { <div class="text-xs opacity-70">⏳ {{ 'bp.pending' | t }}</div> }
        </div></div>
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <div class="flex items-center gap-2"><h2 class="font-bold text-lg grow">💬 WhatsApp</h2>
            @if (bs()?.whatsapp?.status === 'connected') { <span class="badge badge-success">{{ 'bp.connected' | t }}</span> } @else { <span class="badge badge-ghost">{{ bs()?.whatsapp?.status || '—' }}</span> }</div>
          @if (waProvider() === 'cloud') { <div class="alert alert-info text-xs py-2">{{ 'bp.waCloud' | t }}</div> }
          <div class="flex items-center gap-4">
            <div class="avatar"><div class="w-20 rounded-full bg-base-200">@if (b.whatsapp.photo) { <img [src]="'/api/msg-assets/' + b.whatsapp.photo" alt="" /> }</div></div>
            @if (canEdit() && waProvider() !== 'cloud') { <div class="grid gap-1">
              <label class="btn btn-sm btn-outline" [class.btn-disabled]="busy()">📷 {{ 'bp.upload' | t }}<input type="file" class="hidden" accept="image/*" (change)="photoFile('whatsapp', $event)" /></label>
              @if (brand.b().logo_url) { <button type="button" class="btn btn-sm btn-ghost" [disabled]="busy()" (click)="photoLogo('whatsapp')">🎨 {{ 'bp.useLogo' | t }}</button> }
            </div> }
          </div>
          @if (waProvider() !== 'cloud') {
            <label class="form-control"><span class="label-text">{{ 'bp.name' | t }} <span class="opacity-50">({{ (b.whatsapp.name || '').length }}/25)</span></span>
              <input class="input input-bordered input-sm" maxlength="25" [(ngModel)]="b.whatsapp.name" [disabled]="!canEdit()" /></label>
          }
          <label class="form-control"><span class="label-text">{{ 'bp.waAbout' | t }} <span class="opacity-50">({{ (b.whatsapp.about || '').length }}/139)</span></span>
            <input class="input input-bordered input-sm" maxlength="139" [(ngModel)]="b.whatsapp.about" [disabled]="!canEdit()" /></label>
          @if (b.applied?.whatsapp; as a) { <div class="text-xs" [class.text-success]="a.ok" [class.text-warning]="!a.ok">{{ a.ok ? '✓' : '⚠️' }} {{ 'bp.applied' | t }} v{{ a.version }} · {{ i18n.date(a.at) }}@if (a.version < b.version) { · ⏳ {{ 'bp.pending' | t }} }@for (e of a.errors; track $index) { <div>{{ e }}</div> }</div> }
        </div></div>
      </div>
      @if (canEdit()) { <div class="flex justify-end mt-4"><button class="btn btn-primary" [disabled]="busy()" (click)="saveBots()">💾 {{ 'bp.save' | t }}</button></div> }
    }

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
  tab = signal<'design' | 'tpl' | 'bots'>('design');
  brand = inject(BrandInfo);
  bp = signal<any>(null); bs = signal<any>(null); waProvider = signal('qr'); bl = signal('es'); busy = signal(false);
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

  // ---- Perfil de los bots ----
  async loadBots() {
    const r: any = await this.act.run(() => this.api.get('/api/msg-design/bot-profile'));
    if (!r) return;
    const p = r.profile;
    this.bp.set({ ...p, telegram: { ...p.telegram, name: { ...p.telegram.name }, about: { ...p.telegram.about }, short: { ...p.telegram.short } }, whatsapp: { ...p.whatsapp } });
    this.bs.set(r.state); this.waProvider.set(r.wa_provider || 'qr');
  }
  async saveBots() {
    const b = this.bp(); if (!b) return;
    const r: any = await this.act.run(() => this.api.put('/api/msg-design/bot-profile', { telegram: b.telegram, whatsapp: b.whatsapp }), 'common.saved');
    if (r) { await this.loadBots(); setTimeout(() => this.loadBots(), 8000); } // los bots lo aplican en segundos
  }
  // Foto: se recorta cuadrada y se convierte a JPG (lo que piden Telegram y WhatsApp) antes de subirla.
  private async toJpg(src: string): Promise<Blob> {
    const img = new Image(); img.src = src; await img.decode();
    const n = 640, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d')!; g.fillStyle = '#ffffff'; g.fillRect(0, 0, n, n);
    const k = Math.min(n / img.width, n / img.height) * 0.86, w = img.width * k, h = img.height * k;
    g.drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
    return new Promise((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.9));
  }
  private async setPhoto(ch: 'telegram' | 'whatsapp', src: string) {
    this.busy.set(true);
    try { const r: any = await this.api.upload('/api/msg-design/assets?name=bot.jpg', await this.toJpg(src)); this.bp()[ch].photo = r.id; this.bp.set({ ...this.bp() }); }
    catch (e: any) { alert(e?.error?.error || e?.message || 'Error'); } finally { this.busy.set(false); }
  }
  async photoFile(ch: 'telegram' | 'whatsapp', ev: Event) {
    const i = ev.target as HTMLInputElement, f = i.files && i.files[0]; i.value = ''; if (!f) return;
    const url = URL.createObjectURL(f); try { await this.setPhoto(ch, url); } finally { URL.revokeObjectURL(url); }
  }
  async photoLogo(ch: 'telegram' | 'whatsapp') { const u = this.brand.b().logo_url; if (u) await this.setPhoto(ch, u); }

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

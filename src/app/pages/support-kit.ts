import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

const LANGS = ['es', 'en', 'ru', 'zh', 'ar', 'hi', 'bn'];

// Panel → Respuestas rápidas (plantillas para contestar) y Preguntas frecuentes (bot y tienda). Permiso "messages".
@Component({
  selector: 'app-support-kit',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <h1 class="text-2xl grow">⚡ {{ 'sk.title' | t }}</h1>
      @if (canCreate) { <button class="btn btn-primary btn-sm" (click)="tab() === 'replies' ? openR(null) : openF(null)">+ {{ (tab() === 'replies' ? 'sk.newReply' : 'sk.newFaq') | t }}</button> }
    </div>
    <div role="tablist" class="tabs tabs-bordered mb-4">
      <a role="tab" class="tab" [class.tab-active]="tab() === 'replies'" (click)="tab.set('replies')">{{ 'sk.tab.replies' | t }}</a>
      <a role="tab" class="tab" [class.tab-active]="tab() === 'faq'" (click)="tab.set('faq')">{{ 'sk.tab.faq' | t }}</a>
    </div>

    @if (tab() === 'replies') {
      <p class="text-sm opacity-70 mb-3">{{ 'sk.repliesHelp' | t }}</p>
      <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        @for (r of replies(); track r.id) {
          <div class="card bg-base-100 shadow cursor-pointer hover:shadow-lg" (click)="openR(r)"><div class="card-body p-4 gap-1">
            <div class="flex items-center gap-2"><span class="font-mono font-semibold">/{{ r.shortcut }}</span><span class="grow opacity-70 text-sm truncate">{{ r.title }}</span><span class="badge badge-ghost badge-sm">{{ r.uses || 0 }}×</span></div>
            <p class="text-sm opacity-80 line-clamp-3 whitespace-pre-line">{{ first(r.texts) }}</p>
            <div class="flex gap-1">@for (l of langsOf(r.texts); track l) { <span class="badge badge-outline badge-xs uppercase">{{ l }}</span> }</div>
          </div></div>
        } @empty { <div class="opacity-60 text-sm">{{ 'sk.none' | t }}</div> }
      </div>
    }

    @if (tab() === 'faq') {
      <p class="text-sm opacity-70 mb-3">{{ 'sk.faqHelp' | t }}</p>
      <div class="card bg-base-100 shadow"><ul class="divide-y divide-base-200">
        @for (f of faq(); track f.id; let i = $index; let fst = $first; let lst = $last) {
          <li class="flex items-center gap-2 p-3" [class.opacity-50]="!f.active">
            <div class="flex flex-col">@if (canEdit) { <button class="btn btn-ghost btn-xs" [disabled]="fst" (click)="move(i, -1)">▲</button><button class="btn btn-ghost btn-xs" [disabled]="lst" (click)="move(i, 1)">▼</button> }</div>
            <button class="grow text-left" (click)="openF(f)"><div class="font-medium">{{ first(f.q) }}</div><div class="text-xs opacity-60 line-clamp-1">{{ first(f.a) }}</div></button>
            <div class="flex gap-1">@for (l of langsOf(f.q); track l) { <span class="badge badge-outline badge-xs uppercase">{{ l }}</span> }</div>
          </li>
        } @empty { <li class="p-4 opacity-60 text-sm">{{ 'sk.none' | t }}</li> }
      </ul></div>
    }

    @if (r) {
      <dialog class="modal modal-open"><div class="modal-box max-w-2xl">
        <h3 class="font-bold text-lg mb-3">{{ (r.id ? 'sk.reply' : 'sk.newReply') | t }}</h3>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control"><span class="label-text">{{ 'sk.shortcut' | t }}</span><div class="join"><span class="join-item btn btn-sm no-animation">/</span><input class="input input-bordered input-sm join-item grow font-mono lowercase" maxlength="24" [(ngModel)]="r.shortcut" [disabled]="!editable(r)" /></div></label>
          <label class="form-control"><span class="label-text">{{ 'sk.titleF' | t }}</span><input class="input input-bordered input-sm" maxlength="80" [(ngModel)]="r.title" [disabled]="!editable(r)" /></label>
        </div>
        <div class="tabs tabs-boxed tabs-sm mt-3">@for (l of langs; track l) { <a class="tab uppercase" [class.tab-active]="lang() === l" (click)="lang.set(l)">{{ l }}@if (r.texts[l]) { • } </a> }</div>
        <textarea class="textarea textarea-bordered w-full h-40 mt-2" maxlength="2000" [(ngModel)]="r.texts[lang()]" [disabled]="!editable(r)" [placeholder]="'sk.textPh' | t"></textarea>
        <p class="text-xs opacity-60">{{ 'sk.vars' | t }}</p>
        <div class="modal-action">
          @if (r.id && canDelete) { <button class="btn btn-error btn-outline btn-sm me-auto" (click)="delR()">{{ 'common.delete' | t }}</button> }
          <button class="btn btn-sm" (click)="r = null">{{ 'common.cancel' | t }}</button>
          @if (editable(r)) { <button class="btn btn-primary btn-sm" [disabled]="!r.shortcut" (click)="saveR()">{{ 'common.save' | t }}</button> }
        </div>
      </div><div class="modal-backdrop" (click)="r = null"></div></dialog>
    }

    @if (f) {
      <dialog class="modal modal-open"><div class="modal-box max-w-2xl">
        <h3 class="font-bold text-lg mb-3">{{ (f.id ? 'sk.faq' : 'sk.newFaq') | t }}</h3>
        <div class="tabs tabs-boxed tabs-sm">@for (l of langs; track l) { <a class="tab uppercase" [class.tab-active]="lang() === l" (click)="lang.set(l)">{{ l }}@if (f.q[l]) { • } </a> }</div>
        <label class="form-control mt-2"><span class="label-text">{{ 'sk.q' | t }}</span><input class="input input-bordered input-sm" maxlength="200" [(ngModel)]="f.q[lang()]" [disabled]="!editable(f)" /></label>
        <label class="form-control mt-2"><span class="label-text">{{ 'sk.a' | t }}</span><textarea class="textarea textarea-bordered h-40" maxlength="2000" [(ngModel)]="f.a[lang()]" [disabled]="!editable(f)"></textarea></label>
        <label class="label cursor-pointer justify-start gap-2 mt-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="f.active" [disabled]="!editable(f)" /><span class="label-text">{{ 'sk.visible' | t }}</span></label>
        <p class="text-xs opacity-60">{{ 'sk.faqLangs' | t }}</p>
        <div class="modal-action">
          @if (f.id && canDelete) { <button class="btn btn-error btn-outline btn-sm me-auto" (click)="delF()">{{ 'common.delete' | t }}</button> }
          <button class="btn btn-sm" (click)="f = null">{{ 'common.cancel' | t }}</button>
          @if (editable(f)) { <button class="btn btn-primary btn-sm" (click)="saveF()">{{ 'common.save' | t }}</button> }
        </div>
      </div><div class="modal-backdrop" (click)="f = null"></div></dialog>
    }`,
})
export class SupportKit implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canCreate = this.auth.can('messages', 'create'); canEdit = this.auth.can('messages', 'update'); canDelete = this.auth.can('messages', 'delete');
  langs = LANGS;
  tab = signal<'replies' | 'faq'>('replies'); lang = signal('es');
  replies = signal<any[]>([]); faq = signal<any[]>([]);
  r: any = null; f: any = null;
  editable = (x: any) => (x.id ? this.canEdit : this.canCreate);
  first = (o: any) => (o && (o[this.i18n.lang()] || o.es || Object.values(o)[0])) || '';
  langsOf = (o: any) => Object.keys(o || {}).filter((k) => o[k]);

  async ngOnInit() { await Promise.all([this.loadR(), this.loadF()]); }
  async loadR() { const x: any = await this.act.run(() => this.api.get('/api/quick-replies')); if (x) this.replies.set(x.replies); }
  async loadF() { const x: any = await this.act.run(() => this.api.get('/api/faq')); if (x) this.faq.set(x.faq); }
  openR(x: any) { this.lang.set('es'); this.r = x ? { ...x, texts: { ...x.texts } } : { id: null, shortcut: '', title: '', texts: {} }; }
  openF(x: any) { this.lang.set('es'); this.f = x ? { ...x, q: { ...x.q }, a: { ...x.a } } : { id: null, q: {}, a: {}, active: true, sort: this.faq().length }; }
  async saveR() {
    const b = { shortcut: this.r.shortcut, title: this.r.title, texts: this.r.texts };
    if (await this.act.run(() => (this.r.id ? this.api.put(`/api/quick-replies/${this.r.id}`, b) : this.api.post('/api/quick-replies', b)), 'common.saved')) { this.r = null; await this.loadR(); }
  }
  async delR() { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.delete(`/api/quick-replies/${this.r.id}`), 'common.saved')) { this.r = null; await this.loadR(); } }
  async saveF() {
    const b = { q: this.f.q, a: this.f.a, active: !!this.f.active, sort: this.f.sort };
    if (await this.act.run(() => (this.f.id ? this.api.put(`/api/faq/${this.f.id}`, b) : this.api.post('/api/faq', b)), 'common.saved')) { this.f = null; await this.loadF(); }
  }
  async delF() { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.delete(`/api/faq/${this.f.id}`), 'common.saved')) { this.f = null; await this.loadF(); } }
  async move(i: number, d: number) {
    const l = [...this.faq()]; [l[i], l[i + d]] = [l[i + d], l[i]];
    this.faq.set(l);
    for (const [k, x] of l.entries()) if (x.sort !== k) await this.api.put(`/api/faq/${x.id}`, { q: x.q, a: x.a, active: x.active, sort: k }).catch(() => null);
    await this.loadF();
  }
}

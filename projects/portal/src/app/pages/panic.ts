import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { I18n, TPipe } from '../core/i18n';

const KINDS = ['nothing', 'one_server', 'slow', 'drops', 'app'];
const APPS = ['Happ', 'FlClashX', 'v2rayNG', 'V2rayTun', 'Streisand', 'Karing', 'Clash Verge', 'Hiddify'];

// Botón de pánico: «el VPN no me funciona». Un toque avisa al administrador; además se revisa su cuenta y se le dice qué hacer.
@Component({
  selector: 'p-panic',
  imports: [TPipe, FormsModule, RouterLink],
  template: `
    <h1 class="text-2xl font-bold mb-1">🚨 {{ 'pn.title' | t }}</h1>
    <p class="text-sm opacity-70 mb-4">{{ 'pn.hint' | t }}</p>
    @if (!res()) {
      <div class="grid gap-2 sm:grid-cols-2 mb-3">
        @for (k of kinds; track k) { <button class="btn justify-start h-auto py-3" [class.btn-error]="kind() === k" (click)="kind.set(k)">{{ 'pn.k.' + k | t }}</button> }
      </div>
      <div class="grid gap-2 sm:grid-cols-2">
        <select class="select select-bordered" [(ngModel)]="app"><option value="">{{ 'pn.app' | t }}</option>@for (a of apps; track a) { <option [value]="a">{{ a }}</option> }</select>
        <input class="input input-bordered" maxlength="80" [placeholder]="'pn.node' | t" [(ngModel)]="node" />
        <textarea class="textarea textarea-bordered sm:col-span-2" maxlength="500" [placeholder]="'pn.note' | t" [(ngModel)]="note"></textarea>
      </div>
      <button class="btn btn-error btn-lg w-full mt-3" [disabled]="busy()" (click)="send()">🚨 {{ 'pn.send' | t }}</button>
      @if (err()) { <div class="text-error text-sm mt-2">{{ err() }}</div> }
    } @else {
      <div class="alert alert-success mb-3">✅ {{ (res().duplicate ? 'pn.dup' : 'pn.sent') | t }}</div>
      <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2 text-sm">
        <div class="font-semibold">{{ 'pn.diag' | t }}</div>
        <div>{{ 'pn.d.' + res().diagnosis | t }}</div>
        @if (res().diagnosis === 'expired' || res().diagnosis === 'no_sub' || res().diagnosis === 'traffic') { <a class="btn btn-primary btn-sm w-fit" routerLink="/comprar">{{ 'pn.renew' | t }}</a> }
        @if (res().diagnosis === 'ok') { <a class="btn btn-sm w-fit" routerLink="/aplicaciones">📲 {{ 'pn.apps' | t }}</a> }
      </div></div>
    }
    @if (mine().length) {
      <h2 class="font-semibold mt-6 mb-2">{{ 'pn.history' | t }}</h2>
      @for (r of mine(); track r.id) {
        <div class="text-sm border-b border-base-300 py-2 flex gap-2"><span class="grow">{{ 'pn.k.' + r.kind | t }} · {{ i18n.date(r.createdAt) }}</span>
          <span class="badge badge-sm" [class.badge-success]="r.state === 'resolved'" [class.badge-warning]="r.state === 'open'">{{ 'pn.s.' + r.state | t }}</span></div>
        @if (r.answer) { <div class="text-xs opacity-70 pb-2">💬 {{ r.answer }}</div> }
      }
    }`,
})
export class PanicPage implements OnInit {
  private api = inject(Api); i18n = inject(I18n);
  kinds = KINDS; apps = APPS; kind = signal('nothing'); app = ''; node = ''; note = '';
  busy = signal(false); err = signal(''); res = signal<any>(null); mine = signal<any[]>([]);
  async ngOnInit() { this.loadMine(); }
  private async loadMine() { const r = await this.api.get('/api/portal/panic').catch(() => null); if (r) this.mine.set(r.reports); }
  async send() {
    this.busy.set(true); this.err.set('');
    try { this.res.set(await this.api.post('/api/portal/panic', { kind: this.kind(), app: this.app, node: this.node, note: this.note })); this.loadMine(); }
    catch (e: any) { this.err.set(this.i18n.t(e?.status === 429 ? 'pn.wait' : 'common.error')); }
    finally { this.busy.set(false); }
  }
}

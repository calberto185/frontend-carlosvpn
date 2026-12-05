import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Attention } from '../core/attention';
import { ClientChat } from '../shared/client-chat';
import { Realtime } from '../core/realtime';
import { Subscription } from 'rxjs';
import { I18n, TPipe } from '../i18n/i18n';

const POLL_MS = 30000; // respaldo: lo normal es que la bandeja se actualice al instante por WebSocket

// Bandeja de mensajes: los clientes que escribieron (o a los que se les escribió), con no leídos y quién atiende.
// A la derecha, el chat con el cliente elegido (le llega por Telegram).
@Component({
  selector: 'app-inbox',
  imports: [FormsModule, RouterLink, TPipe, ClientChat],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <span class="inline-block w-2 h-2 rounded-full" [class]="rt.connected() ? 'bg-success animate-pulse' : 'bg-base-300'" [title]="(rt.connected() ? 'msg.live' : 'msg.offline') | t"></span>
      <h1 class="text-2xl grow">{{ 'msg.title' | t }} @if (unread()) { <span class="badge badge-error ms-1">{{ unread() }} {{ 'msg.unread' | t }}</span> }</h1>
      <input class="input input-bordered input-sm w-64" [placeholder]="'msg.searchPh' | t" [ngModel]="q()" (ngModelChange)="q.set($event)" (keyup.enter)="load()" />
    </div>
    <div class="grid gap-4 lg:grid-cols-[22rem_1fr] h-[calc(100vh-11rem)] min-h-[28rem]">
      <div class="bg-base-100 rounded-box shadow overflow-y-auto" [class.hidden]="sel() && narrow()">
        <ul class="menu w-full p-1">
          @for (it of items(); track it.client.id) {
            <li><a [class.active]="sel() === it.client.id" (click)="pick(it.client.id)">
              <div class="flex flex-col min-w-0 grow">
                <div class="flex items-center gap-1">
                  <span class="font-medium truncate grow">{{ it.client.name }}</span>
                  @if (it.unread) { <span class="badge badge-error badge-sm">{{ it.unread }}</span> }
                  @if (it.open) { <span class="badge badge-success badge-xs" [title]="('msg.owner' | t) + ': ' + it.owner.name">●</span> }
                </div>
                <span class="text-xs opacity-60 truncate">{{ it.last.direction === 'out' ? '↪ ' : '' }}{{ it.last.media && !it.last.text ? '📎' : it.last.text }}</span>
                <span class="text-[10px] opacity-50">{{ i18n.date(it.last.at) }}@if (it.client.telegram_username) { · @{{ it.client.telegram_username }} }@if (it.open) { · {{ it.owner.mine ? ('msg.you' | t) : it.owner.name }} }</span>
              </div>
            </a></li>
          } @empty { <li class="opacity-60 p-4 text-sm">{{ 'msg.empty' | t }}</li> }
        </ul>
      </div>
      <div class="bg-base-100 rounded-box shadow p-3 flex flex-col min-h-0" [class.hidden]="!sel() && narrow()">
        @if (sel(); as id) {
          <div class="flex items-center gap-2 mb-2">
            @if (narrow()) { <button class="btn btn-ghost btn-sm" (click)="pick('')">←</button> }
            <span class="font-semibold grow">{{ nameOf(id) }}</span>
            @if (auth.can('clients', 'view')) { <a class="btn btn-sm btn-ghost" [routerLink]="['/clients', id]">{{ 'msg.viewProfile' | t }} →</a> }
          </div>
          <div class="grow min-h-0"><app-client-chat [clientId]="id" (changed)="load()" /></div>
        } @else { <div class="m-auto opacity-60 text-sm">{{ 'msg.pick' | t }}</div> }
      </div>
    </div>`,
})
export class Inbox implements OnInit, OnDestroy {
  private api = inject(Api); private route = inject(ActivatedRoute); private router = inject(Router); private attention = inject(Attention);
  rt = inject(Realtime); private sub: Subscription | null = null; private soon: ReturnType<typeof setTimeout> | null = null;
  auth = inject(Auth); i18n = inject(I18n);
  items = signal<any[]>([]); unread = signal(0); sel = signal(''); q = signal('');
  narrow = signal(window.innerWidth < 1024);
  private timer: ReturnType<typeof setInterval> | null = null;
  private onResize = () => this.narrow.set(window.innerWidth < 1024);
  nameOf = (id: string) => this.items().find((x) => x.client.id === id)?.client.name || '';

  ngOnInit() {
    this.sel.set(this.route.snapshot.queryParamMap.get('client') || '');
    this.load();
    this.timer = setInterval(() => { if (!document.hidden) this.load(); }, POLL_MS);
    this.sub = this.rt.events.subscribe((e) => {
      if (e.type !== 'message' && e.type !== 'conversation') return;
      if (this.soon) clearTimeout(this.soon);
      this.soon = setTimeout(() => this.load(), 200);
    });
    window.addEventListener('resize', this.onResize);
  }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); this.sub?.unsubscribe(); window.removeEventListener('resize', this.onResize); }
  async load() {
    try {
      const r = await this.api.get('/api/inbox', { q: this.q().trim() || undefined });
      this.items.set(r.items); this.unread.set(r.unread); this.attention.refresh();
    } catch { /* la bandeja se reintenta sola */ }
  }
  pick(id: string) { this.sel.set(id); this.router.navigate([], { queryParams: { client: id || null }, replaceUrl: true }); }
}

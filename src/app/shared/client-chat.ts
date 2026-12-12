import { Component, ElementRef, OnChanges, OnDestroy, OnInit, ViewChild, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Attention } from '../core/attention';
import { Realtime } from '../core/realtime';
import { Subscription } from 'rxjs';
import { Act } from './act';
import { I18n, TPipe } from '../i18n/i18n';
import { Ticks } from './ticks';
import { Sound } from '../core/sound';

// Los mensajes llegan en tiempo real (WebSocket). El repaso es de respaldo: cada 30 s con el socket conectado, cada 4 s sin él.
const POLL_LIVE_MS = 30000, POLL_OFFLINE_MS = 4000;

// Chat con un cliente: lo que se escribe aquí le llega por el bot de Telegram, y sus respuestas aparecen aquí.
// Es la misma conversación que un admin puede llevar desde el bot: cualquiera de los dos lados puede continuarla.
@Component({
  selector: 'app-client-chat',
  imports: [FormsModule, TPipe, Ticks],
  template: `
    @if (data(); as d) {
      <div class="flex flex-col h-full min-h-0">
        <div class="flex flex-wrap items-center gap-2 pb-2 border-b border-base-300">
          @if (d.open) {
            <span class="badge badge-success badge-sm">● {{ 'msg.open' | t }}</span>
            <span class="text-xs opacity-70 grow">{{ 'msg.owner' | t }}: {{ d.open.mine ? ('msg.you' | t) : d.open.name }}</span>
            @if (auth.can('messages', 'update')) { <button class="btn btn-xs btn-outline btn-error" (click)="closeChat()">{{ 'msg.close' | t }}</button> }
          } @else { <span class="text-xs opacity-70 grow">{{ 'msg.noOpen' | t }}</span> }
          <button class="btn btn-ghost btn-xs" [title]="(sound.on() ? 'chat.soundOff' : 'chat.soundOn') | t" (click)="sound.toggle()">{{ sound.on() ? '🔔' : '🔕' }}</button>
          <button class="btn btn-ghost btn-xs" [attr.aria-label]="'common.refresh' | t" (click)="load()">↻</button>
        </div>

        <div #scroller class="grow min-h-0 overflow-y-auto py-3 px-2 space-y-1.5 rounded-box" style="background:#efeae2">
          @for (m of d.messages; track m.id; let i = $index) {
            @if (m.conversation_id && m.conversation_id !== d.messages[i - 1]?.conversation_id) {
              <div class="divider text-xs opacity-60 my-1">{{ 'msg.convStart' | t }} · {{ convOwner(m.conversation_id) }} · {{ i18n.date(convOf(m.conversation_id)?.opened_at) }}</div>
            }
            @if (day(m.at) !== day(d.messages[i - 1]?.at)) { <div class="flex justify-center my-2"><span class="text-[11px] px-3 py-1 rounded-lg shadow-sm" style="background:#fff;color:#54656f">{{ dayLabel(m.at) }}</span></div> }
            <div class="flex group" [class.justify-end]="m.direction === 'out'">
              <div class="max-w-[80%] rounded-lg px-2.5 pt-1.5 pb-1 text-sm shadow-sm" style="color:#111b21" [style.background]="m.direction === 'out' ? '#d9fdd3' : '#ffffff'" [class.rounded-tr-none]="m.direction === 'out'" [class.rounded-tl-none]="m.direction !== 'out'">
                @if (m.direction === 'out') { <div class="text-[11px] font-semibold" style="color:#1fa855">{{ m.by_name }}</div> }
                @if (m.media) { <div class="italic opacity-80">{{ 'msg.media' | t }}</div> }
                @if (m.text) { <span class="whitespace-pre-wrap break-words">{{ m.text }}</span> }
                <span class="float-right ms-3 mt-1 flex gap-1 items-center text-[10.5px]" style="color:#667781">
                  @if (auth.can('messages', 'delete')) { <button class="opacity-0 group-hover:opacity-100 hover:text-error" [title]="'common.delete' | t" (click)="removeMsg(m)">🗑</button> }
                  @if (m.channel && m.channel !== 'web') { <span [title]="m.channel">{{ m.channel === 'whatsapp' ? '🟢' : m.channel === 'telegram' ? '✈️' : '' }}</span> }
                  <span>{{ hhmm(m.at) }}</span>
                  @if (m.direction === 'out') { <app-ticks [status]="m.status" [title]="('chat.st.' + m.status) | t" /> }
                </span>
              </div>
            </div>
            @if (m.conversation_id && convOf(m.conversation_id)?.closed_at && m.conversation_id !== d.messages[i + 1]?.conversation_id) {
              <div class="divider text-xs opacity-60 my-1">{{ 'msg.convEnd' | t }} · {{ i18n.date(convOf(m.conversation_id)?.closed_at) }}</div>
            }
          } @empty { <div class="text-center text-sm opacity-60 py-10">{{ 'msg.emptyChat' | t }}</div> }
        </div>

        @if (!d.can_chat) { <div class="alert alert-warning text-sm py-2">{{ 'msg.noTelegram' | t }}</div> }
        @else if (auth.can('messages', 'create')) {
          @if (d.open && !d.open.mine) { <div class="text-xs text-warning mb-1">{{ 'msg.takeOver' | t }} {{ d.open.name }}</div> }
          <div class="flex gap-2 items-end pt-2 border-t border-base-300">
            <textarea class="textarea textarea-bordered grow min-h-10 max-h-40 text-sm" rows="2" maxlength="1000" [placeholder]="'msg.placeholder' | t"
                      [ngModel]="text()" (ngModelChange)="text.set($event)" (keydown.enter)="onEnter($event)"></textarea>
            <div class="dropdown dropdown-top dropdown-end">
              <button type="button" tabindex="0" class="btn btn-ghost" [title]="'msg.quick' | t" (click)="loadQuick()">⚡</button>
              <ul tabindex="0" class="dropdown-content menu bg-base-100 rounded-box shadow z-10 w-72 max-h-72 overflow-y-auto">
                @for (q of quick(); track q.id) { <li><a (click)="useQuick(q)"><span class="font-mono text-xs opacity-60">/{{ q.shortcut }}</span> {{ q.title }}</a></li> }
                @empty { <li class="p-2 text-xs opacity-60">{{ 'msg.quickNone' | t }}</li> }
              </ul>
            </div>
            <button class="btn btn-primary" [disabled]="!text().trim() || sending()" (click)="send()">{{ 'msg.send' | t }}</button>
          </div>
        }

        @if (showHistory() && d.conversations.length) {
          <details class="mt-3"><summary class="text-sm cursor-pointer">{{ 'msg.conversations' | t }} ({{ d.conversations.length }})</summary>
            <ul class="text-sm mt-2 space-y-1">
              @for (c of d.conversations; track c.id) {
                <li class="flex items-center gap-2">
                  <span class="badge badge-sm" [class]="c.open ? 'badge-success' : 'badge-ghost'">{{ (c.open ? 'msg.open' : 'msg.closed') | t }}</span>
                  <span class="grow">{{ i18n.date(c.opened_at) }} · {{ c.count }} {{ 'msg.messages' | t }} · {{ c.owner }}</span>
                  @if (auth.can('messages', 'delete')) { <button class="btn btn-ghost btn-xs text-error" (click)="removeConv(c)">{{ 'common.delete' | t }}</button> }
                </li>
              }
            </ul>
          </details>
        }
      </div>
    } @else { <div class="skeleton h-64 w-full"></div> }`,
  host: { class: 'block h-full' },
})
export class ClientChat implements OnInit, OnChanges, OnDestroy {
  private api = inject(Api); private act = inject(Act); private attention = inject(Attention); private rt = inject(Realtime);
  sound = inject(Sound);
  // Hora (HH:MM) y separadores de día, como en WhatsApp.
  hhmm = (v: string) => new Date(v).toLocaleTimeString(this.i18n.lang(), { hour: '2-digit', minute: '2-digit' });
  day = (v?: string) => (v ? new Date(v).toDateString() : '');
  dayLabel = (v: string) => { const d = new Date(v), t = new Date(); const y = new Date(t); y.setDate(t.getDate() - 1);
    return d.toDateString() === t.toDateString() ? this.i18n.t('chat.today') : d.toDateString() === y.toDateString() ? this.i18n.t('chat.yesterday') : d.toLocaleDateString(this.i18n.lang(), { day: 'numeric', month: 'long', year: 'numeric' }); };
  // Pestaña en segundo plano: se actualiza sin marcar leído; al volver a la pestaña, se marca.
  private onVisible = () => { if (!document.hidden) this.load(true); };
  private sub: Subscription | null = null; private lastPoll = 0;
  auth = inject(Auth); i18n = inject(I18n);
  clientId = input.required<string>();
  showHistory = input(true);
  changed = output<void>(); // para que la bandeja se actualice al enviar/cerrar/borrar
  @ViewChild('scroller') scroller?: ElementRef<HTMLDivElement>;
  data = signal<any>(null); text = signal(''); sending = signal(false);
  quick = signal<any[]>([]);
  async loadQuick() { if (this.quick().length) return; try { const r: any = await this.api.get('/api/quick-replies'); this.quick.set(r.replies || []); } catch { /* sin permiso */ } }
  async useQuick(q: any) {
    try { const r: any = await this.api.get(`/api/quick-replies/${encodeURIComponent(q.shortcut)}/render`, { client_id: this.clientId() }); const cur = this.text().trim(); this.text.set(cur ? `${cur}\n${r.text}` : r.text); }
    catch { /* */ }
    (document.activeElement as HTMLElement | null)?.blur();
  }
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastCount = -1;
  private convs = computed(() => new Map<string, any>((this.data()?.conversations || []).map((c: any) => [c.id, c])));
  convOf = (id: string) => this.convs().get(id);
  convOwner = (id: string) => this.convOf(id)?.owner || '';
  time = (v: string) => { const d = new Date(v); const same = d.toDateString() === new Date().toDateString(); return same ? d.toLocaleTimeString(this.i18n.lang(), { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString(this.i18n.lang(), { dateStyle: 'short', timeStyle: 'short' }); };

  ngOnInit() {
    document.addEventListener('visibilitychange', this.onVisible);
    this.sub = this.rt.events.subscribe((e) => { if ((e.type === 'message' || e.type === 'conversation') && e.client_id === this.clientId()) this.load(true); });
    this.timer = setInterval(() => {
      const every = this.rt.connected() ? POLL_LIVE_MS : POLL_OFFLINE_MS;
      if (!document.hidden && Date.now() - this.lastPoll >= every) this.load(true);
    }, POLL_OFFLINE_MS);
  }
  ngOnChanges() { this.data.set(null); this.lastCount = -1; this.text.set(''); this.load(); }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); this.sub?.unsubscribe(); document.removeEventListener('visibilitychange', this.onVisible); }

  async load(silent = false) {
    const id = this.clientId();
    this.lastPoll = Date.now();
    try {
      const r = await this.api.get(`/api/clients/${id}/chat`, document.hidden ? { peek: '1' } : undefined);
      if (id !== this.clientId()) return;
      this.data.set(r);
      if (r.messages.length !== this.lastCount) { this.lastCount = r.messages.length; this.scrollDown(); this.attention.refresh(); }
    } catch (e) { if (!silent) this.act.run(() => Promise.reject(e)); }
  }
  private scrollDown() { setTimeout(() => { const el = this.scroller?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, 0); }
  onEnter(e: Event) { const k = e as KeyboardEvent; if (k.shiftKey) return; k.preventDefault(); this.send(); }
  async send() {
    const text = this.text().trim(); if (!text || this.sending()) return;
    this.sending.set(true);
    const r = await this.act.run(() => this.api.post(`/api/clients/${this.clientId()}/chat`, { text }));
    this.sending.set(false);
    if (r) { this.text.set(''); await this.load(); this.changed.emit(); }
  }
  async closeChat() {
    if (!confirm(this.i18n.t('msg.closeAsk'))) return;
    const r = await this.act.run(() => this.api.post(`/api/clients/${this.clientId()}/chat/close`), 'common.saved');
    if (r) { await this.load(); this.changed.emit(); }
  }
  async removeMsg(m: any) {
    if (!confirm(this.i18n.t('msg.deleteAsk'))) return;
    const r = await this.act.run(() => this.api.delete(`/api/messages/${m.id}`), 'msg.deleted');
    if (r) { await this.load(); this.changed.emit(); }
  }
  async removeConv(c: any) {
    if (!confirm(this.i18n.t('msg.deleteConvAsk'))) return;
    const r = await this.act.run(() => this.api.delete(`/api/conversations/${c.id}`), 'msg.deleted');
    if (r) { await this.load(); this.changed.emit(); }
  }
}

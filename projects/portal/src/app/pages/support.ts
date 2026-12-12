import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Api, ApiError } from '../core/api';
import { Rt } from '../core/rt';
import { Session } from '../core/session';
import { I18n, TPipe } from '../core/i18n';
import { Sound } from '../core/sound';
import { Ticks } from '../core/ticks';

// Soporte: el mismo chat que con el bot. Lo que escribe aquí le llega al equipo; sus respuestas aparecen al instante
// (y también le llegan por Telegram).
@Component({
  selector: 'p-support',
  imports: [FormsModule, TPipe, Ticks],
  template: `
    <div class="card bg-base-100 shadow h-[calc(100vh-12rem)] md:h-[calc(100vh-10rem)]"><div class="card-body p-3 flex flex-col min-h-0">
      <div class="flex items-center gap-2 pb-2 border-b border-base-300">
        <h1 class="font-semibold grow">💬 {{ 'sup.title' | t }}</h1>
        <span class="w-2 h-2 rounded-full" [class]="rt.connected() ? 'bg-success animate-pulse' : 'bg-base-300'"></span>
        @if (open()) { <span class="badge badge-success badge-sm">{{ 'sup.open' | t }}</span> }
        <button class="btn btn-ghost btn-xs" [title]="(sound.on() ? 'chat.soundOff' : 'chat.soundOn') | t" (click)="sound.toggle()">{{ sound.on() ? '🔔' : '🔕' }}</button>
      </div>
      <div #box class="grow min-h-0 overflow-y-auto py-3 px-2 space-y-1.5 rounded-box" style="background:#efeae2">
        @for (m of messages(); track m.id; let i = $index) {
          @if (day(m.at) !== day(messages()[i - 1]?.at)) { <div class="flex justify-center my-2"><span class="text-[11px] px-3 py-1 rounded-lg shadow-sm" style="background:#fff;color:#54656f">{{ dayLabel(m.at) }}</span></div> }
          <div class="flex" [class.justify-end]="m.direction === 'in'">
            <div class="max-w-[85%] rounded-lg px-2.5 pt-1.5 pb-1 text-sm shadow-sm" style="color:#111b21" [style.background]="m.direction === 'in' ? '#d9fdd3' : '#ffffff'" [class.rounded-tr-none]="m.direction === 'in'" [class.rounded-tl-none]="m.direction !== 'in'">
              @if (m.direction !== 'in') { <div class="text-[11px] font-semibold" style="color:#1fa855">{{ 'sup.team' | t }}</div> }
              @if (m.media) { <div class="italic opacity-80">📎 {{ 'sup.media' | t }}</div> }
              @if (m.text) { <span class="whitespace-pre-wrap break-words">{{ m.text }}</span> }
              <span class="float-right ms-3 mt-1 flex gap-1 items-center text-[10.5px]" style="color:#667781">
                <span>{{ hhmm(m.at) }}</span>
                @if (m.direction === 'in') { <app-ticks [status]="m.status" [title]="('chat.st.' + m.status) | t" /> }
              </span>
            </div>
          </div>
        } @empty { <div class="text-center text-sm opacity-60 py-10">{{ 'sup.empty' | t }}</div> }
      </div>
      @if (error()) { <div class="alert alert-error text-sm py-2">{{ error() }}</div> }
      <div class="flex gap-2 items-end pt-2 border-t border-base-300">
        <textarea class="textarea textarea-bordered grow min-h-10 max-h-32 text-sm" rows="2" maxlength="1000" [placeholder]="'sup.placeholder' | t"
                  [ngModel]="text()" (ngModelChange)="text.set($event)" (keydown.enter)="enter($event)"></textarea>
        <button class="btn btn-primary" [disabled]="!text().trim() || busy()" (click)="send()">➤</button>
      </div>
      @if (s.me()?.support_url) { <a class="link text-xs opacity-70 mt-1" [href]="s.me().support_url" target="_blank" rel="noopener">{{ 'sup.orTelegram' | t }}</a> }
    </div></div>`,
})
export class Support implements OnInit, OnDestroy {
  private api = inject(Api);
  rt = inject(Rt); s = inject(Session); i18n = inject(I18n); sound = inject(Sound);
  hhmm = (v: string) => new Date(v).toLocaleTimeString(this.i18n.lang(), { hour: '2-digit', minute: '2-digit' });
  day = (v?: string) => (v ? new Date(v).toDateString() : '');
  dayLabel = (v: string) => { const d = new Date(v), t = new Date(); const y = new Date(t); y.setDate(t.getDate() - 1);
    return d.toDateString() === t.toDateString() ? this.i18n.t('chat.today') : d.toDateString() === y.toDateString() ? this.i18n.t('chat.yesterday') : d.toLocaleDateString(this.i18n.lang(), { day: 'numeric', month: 'long', year: 'numeric' }); };
  // En segundo plano se actualiza sin marcar leído; al volver a la pestaña, se marca (✓✓ azul para el equipo).
  private onVisible = () => { if (!document.hidden) this.load(); };
  @ViewChild('box') box?: ElementRef<HTMLDivElement>;
  messages = signal<any[]>([]); open = signal(false); text = signal(''); busy = signal(false); error = signal('');
  private sub: Subscription | null = null; private timer: ReturnType<typeof setInterval> | null = null; private count = -1;

  ngOnInit() {
    this.load();
    document.addEventListener('visibilitychange', this.onVisible);
    this.sub = this.rt.events.subscribe((e: any) => {
      if (e.type === 'message' && e.direction === 'out' && !e.action) this.sound.play(); // respuesta del equipo
      if (e.type === 'message' || e.type === 'conversation') this.load();
    });
    this.timer = setInterval(() => { if (!document.hidden && !this.rt.connected()) this.load(); }, 5000); // sin socket: se consulta
  }
  ngOnDestroy() { this.sub?.unsubscribe(); if (this.timer) clearInterval(this.timer); document.removeEventListener('visibilitychange', this.onVisible); }
  async load() {
    try {
      const r = await this.api.get(document.hidden ? '/api/portal/chat' : '/api/portal/chat?seen=1');
      this.messages.set(r.messages); this.open.set(r.open);
      if (r.messages.length !== this.count) { this.count = r.messages.length; setTimeout(() => { const el = this.box?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, 0); }
    } catch { /* se reintenta */ }
  }
  enter(e: Event) { const k = e as KeyboardEvent; if (k.shiftKey) return; k.preventDefault(); this.send(); }
  async send() {
    const t = this.text().trim(); if (!t || this.busy()) return;
    this.busy.set(true); this.error.set('');
    try { await this.api.post('/api/portal/chat', { text: t }); this.text.set(''); await this.load(); }
    catch (e) { this.error.set(this.i18n.t((e as ApiError).code === 'rate_limited' ? 'common.rateLimited' : 'common.error')); }
    finally { this.busy.set(false); }
  }
}

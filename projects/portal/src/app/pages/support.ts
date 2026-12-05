import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Api, ApiError } from '../core/api';
import { Rt } from '../core/rt';
import { Session } from '../core/session';
import { I18n, TPipe } from '../core/i18n';

// Soporte: el mismo chat que con el bot. Lo que escribe aquí le llega al equipo; sus respuestas aparecen al instante
// (y también le llegan por Telegram).
@Component({
  selector: 'p-support',
  imports: [FormsModule, TPipe],
  template: `
    <div class="card bg-base-100 shadow h-[calc(100vh-12rem)] md:h-[calc(100vh-10rem)]"><div class="card-body p-3 flex flex-col min-h-0">
      <div class="flex items-center gap-2 pb-2 border-b border-base-300">
        <h1 class="font-semibold grow">💬 {{ 'sup.title' | t }}</h1>
        <span class="w-2 h-2 rounded-full" [class]="rt.connected() ? 'bg-success animate-pulse' : 'bg-base-300'"></span>
        @if (open()) { <span class="badge badge-success badge-sm">{{ 'sup.open' | t }}</span> }
      </div>
      <div #box class="grow min-h-0 overflow-y-auto py-3 space-y-2">
        @for (m of messages(); track m.id) {
          <div class="flex" [class.justify-end]="m.direction === 'in'">
            <div class="max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm" [class]="m.direction === 'in' ? 'bg-primary text-primary-content rounded-br-sm' : 'bg-base-200 rounded-bl-sm'">
              @if (m.media) { <div class="italic opacity-80">📎 {{ 'sup.media' | t }}</div> }
              @if (m.text) { <div class="whitespace-pre-wrap break-words">{{ m.text }}</div> }
              <div class="text-[10px] opacity-60 mt-1">{{ m.direction === 'in' ? ('sup.you' | t) : ('sup.team' | t) }} · {{ i18n.time(m.at) }}</div>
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
  rt = inject(Rt); s = inject(Session); i18n = inject(I18n);
  @ViewChild('box') box?: ElementRef<HTMLDivElement>;
  messages = signal<any[]>([]); open = signal(false); text = signal(''); busy = signal(false); error = signal('');
  private sub: Subscription | null = null; private timer: ReturnType<typeof setInterval> | null = null; private count = -1;

  ngOnInit() {
    this.load();
    this.sub = this.rt.events.subscribe((e) => { if (e.type === 'message' || e.type === 'conversation') this.load(); });
    this.timer = setInterval(() => { if (!document.hidden && !this.rt.connected()) this.load(); }, 5000); // sin socket: se consulta
  }
  ngOnDestroy() { this.sub?.unsubscribe(); if (this.timer) clearInterval(this.timer); }
  async load() {
    try {
      const r = await this.api.get('/api/portal/chat');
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

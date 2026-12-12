import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { TPipe } from '../i18n/i18n';

const esc = (s: string) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const rel = (u: string) => String(u || '').replace(/^https?:\/\/[^/]+(\/api\/msg-assets\/)/, '$1'); // en el panel, por su propio dominio

// Vista previa de un mensaje en los tres canales (lo que devuelve /api/msg-design/preview).
@Component({
  selector: 'app-msg-preview',
  imports: [TPipe],
  template: `
    @if (p) {
      <div class="tabs tabs-boxed tabs-sm mb-2 w-fit">
        <a class="tab" [class.tab-active]="ch() === 'email'" (click)="ch.set('email')">📧 {{ 'mp.email' | t }}</a>
        <a class="tab" [class.tab-active]="ch() === 'telegram'" (click)="ch.set('telegram')">✈️ Telegram</a>
        <a class="tab" [class.tab-active]="ch() === 'whatsapp'" (click)="ch.set('whatsapp')">💬 WhatsApp</a>
      </div>
      @switch (ch()) {
        @case ('email') {
          <div class="flex items-center gap-2 mb-2 text-sm">
            <span class="opacity-60">{{ 'mp.subject' | t }}:</span><b class="truncate grow">{{ p.email.subject }}</b>
            <div class="join"><button type="button" class="btn btn-xs join-item" [class.btn-active]="!mobile()" (click)="mobile.set(false)">🖥</button><button type="button" class="btn btn-xs join-item" [class.btn-active]="mobile()" (click)="mobile.set(true)">📱</button></div>
          </div>
          <div class="bg-base-200 rounded-box p-2 flex justify-center">
            <iframe class="bg-white rounded border-0 h-[34rem] transition-all" [style.width]="mobile() ? '375px' : '100%'" [attr.srcdoc]="emailHtml()" sandbox="allow-popups" title="email"></iframe>
          </div>
        }
        @case ('telegram') {
          <div class="rounded-box p-4 min-h-40" style="background:#c8d7b0">
            <div class="max-w-sm bg-white text-[#111] rounded-2xl rounded-bl-sm shadow overflow-hidden text-sm">
              @if (p.telegram?.photo) { <img [src]="rel(p.telegram.photo)" alt="" class="w-full" /> }
              <div class="px-3 py-2 whitespace-pre-wrap break-words [&_a]:text-[#2481cc] [&_blockquote]:border-l-4 [&_blockquote]:border-[#2481cc] [&_blockquote]:pl-2" [innerHTML]="p.telegram?.text"></div>
            </div>
            <div class="max-w-sm mt-1 grid gap-1">
              @for (b of p.telegram?.buttons || []; track $index) { <div class="bg-white/70 text-[#2481cc] text-sm text-center rounded-lg py-1.5 font-medium">{{ b.text }} ↗</div> }
            </div>
          </div>
        }
        @case ('whatsapp') {
          <div class="rounded-box p-4 min-h-40" style="background:#e5ddd5">
            <div class="max-w-sm bg-[#dcf8c6] text-[#111] rounded-lg shadow overflow-hidden text-sm">
              @if (p.whatsapp?.photo) { <img [src]="rel(p.whatsapp.photo)" alt="" class="w-full" /> }
              <div class="px-3 py-2 whitespace-pre-wrap break-words" [innerHTML]="wa()"></div>
            </div>
          </div>
        }
      }
    } @else { <div class="text-sm opacity-60">{{ 'mp.empty' | t }}</div> }`,
})
export class MsgPreview implements OnChanges {
  private sanitizer = inject(DomSanitizer);
  @Input() p: any = null;
  ch = signal<'email' | 'telegram' | 'whatsapp'>('email'); mobile = signal(false);
  emailHtml = signal<SafeHtml | string>(''); wa = signal('');
  rel = rel;
  ngOnChanges() {
    if (!this.p) return;
    this.emailHtml.set(this.sanitizer.bypassSecurityTrustHtml(String(this.p.email?.html || '').replace(/https?:\/\/[^"']+(\/api\/msg-assets\/)/g, '$1')));
    // WhatsApp: *negrita*, _cursiva_, ~tachado~ + botones como enlaces escritos.
    const w = this.p.whatsapp || {};
    const txt = [w.text || '', ...(w.buttons || []).map((b: any) => `🔗 ${b.text}: ${b.url}`)].filter(Boolean).join('\n\n');
    this.wa.set(esc(txt).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>').replace(/~([^~\n]+)~/g, '<s>$1</s>'));
  }
}

import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnChanges, Output, ViewChild, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { TPipe } from '../i18n/i18n';

export const RICH = '<!--rich-->';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
/** Texto plano de siempre → HTML para editarlo (párrafos, saltos y enlaces). */
export function toEditable(v: string): string {
  if (!v) return '';
  if (v.startsWith(RICH)) return v.slice(RICH.length);
  return v.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>')}</p>`).join('');
}

// Editor de mensajes «tipo Word»: títulos, negrita, cursiva, subrayado, colores, listas, alineación, enlaces, imágenes
// (se suben al panel), botones con enlace y variables ({nombre}, {vence}…). Devuelve el texto con formato (RICH + HTML);
// el backend lo sanea y lo adapta a correo, Telegram y WhatsApp.
@Component({
  selector: 'app-rich-editor',
  imports: [TPipe],
  styles: [`
    .ed { min-height: 12rem; max-height: 32rem; overflow: auto; padding: .75rem 1rem; outline: none; line-height: 1.55; }
    .ed :is(h2) { font-size: 1.3rem; font-weight: 700; margin: .3rem 0 .5rem; }
    .ed :is(h3) { font-size: 1.1rem; font-weight: 700; margin: .3rem 0 .4rem; }
    .ed p { margin: 0 0 .6rem; }
    .ed ul { list-style: disc; padding-inline-start: 1.4rem; margin: 0 0 .6rem; }
    .ed ol { list-style: decimal; padding-inline-start: 1.4rem; margin: 0 0 .6rem; }
    .ed a { color: oklch(var(--p)); text-decoration: underline; }
    .ed a.btn-msg, .ed a.btn { display: inline-block; padding: .45rem 1rem; border-radius: .5rem; background: oklch(var(--p)); color: oklch(var(--pc)); text-decoration: none; font-weight: 700; height: auto; min-height: 0; border: 0; }
    .ed img { max-width: 100%; border-radius: .5rem; margin: .25rem 0 .6rem; }
    .ed blockquote { border-inline-start: 4px solid oklch(var(--p)); padding: .3rem .8rem; margin: 0 0 .6rem; background: oklch(var(--b2)); }
    .ed:empty:before { content: attr(data-ph); opacity: .45; }
  `],
  template: `
    <div class="border border-base-300 rounded-box bg-base-100">
      <div class="flex flex-wrap items-center gap-1 p-1 border-b border-base-300 bg-base-200 rounded-t-box">
        <select class="select select-xs" (change)="block($any($event.target).value); $any($event.target).value = ''" [disabled]="disabled">
          <option value="">{{ 're.style' | t }}</option><option value="h2">{{ 're.h2' | t }}</option><option value="h3">{{ 're.h3' | t }}</option><option value="p">{{ 're.p' | t }}</option><option value="blockquote">{{ 're.quote' | t }}</option>
        </select>
        <button type="button" class="btn btn-xs btn-ghost font-bold" [title]="'re.bold' | t" (mousedown)="$event.preventDefault()" (click)="cmd('bold')" [disabled]="disabled">B</button>
        <button type="button" class="btn btn-xs btn-ghost italic" [title]="'re.italic' | t" (mousedown)="$event.preventDefault()" (click)="cmd('italic')" [disabled]="disabled">I</button>
        <button type="button" class="btn btn-xs btn-ghost underline" [title]="'re.underline' | t" (mousedown)="$event.preventDefault()" (click)="cmd('underline')" [disabled]="disabled">U</button>
        <button type="button" class="btn btn-xs btn-ghost line-through" [title]="'re.strike' | t" (mousedown)="$event.preventDefault()" (click)="cmd('strikeThrough')" [disabled]="disabled">S</button>
        <div class="dropdown">
          <button type="button" tabindex="0" class="btn btn-xs btn-ghost" [title]="'re.color' | t" (mousedown)="$event.preventDefault()" [disabled]="disabled">🎨</button>
          <div tabindex="0" class="dropdown-content z-20 p-2 shadow bg-base-100 rounded-box flex gap-1">
            @for (c of colors; track c) { <button type="button" class="w-6 h-6 rounded border border-base-300" [style.background]="c" (mousedown)="$event.preventDefault()" (click)="color(c)"></button> }
          </div>
        </div>
        <span class="w-px h-5 bg-base-300 mx-1"></span>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.ul' | t" (mousedown)="$event.preventDefault()" (click)="cmd('insertUnorderedList')" [disabled]="disabled">• ≡</button>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.ol' | t" (mousedown)="$event.preventDefault()" (click)="cmd('insertOrderedList')" [disabled]="disabled">1. ≡</button>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.center' | t" (mousedown)="$event.preventDefault()" (click)="cmd('justifyCenter')" [disabled]="disabled">↔</button>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.left' | t" (mousedown)="$event.preventDefault()" (click)="cmd('justifyLeft')" [disabled]="disabled">⇤</button>
        <span class="w-px h-5 bg-base-300 mx-1"></span>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.link' | t" (mousedown)="$event.preventDefault()" (click)="link()" [disabled]="disabled">🔗</button>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.button' | t" (mousedown)="$event.preventDefault()" (click)="button()" [disabled]="disabled">🔘 {{ 're.buttonShort' | t }}</button>
        <label class="btn btn-xs btn-ghost" [class.btn-disabled]="disabled || uploading()" [title]="'re.image' | t">{{ uploading() ? '…' : '🖼' }}<input type="file" class="hidden" accept="image/png,image/jpeg,image/webp,image/gif" (change)="image($event)" [disabled]="disabled" /></label>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.hr' | t" (mousedown)="$event.preventDefault()" (click)="cmd('insertHorizontalRule')" [disabled]="disabled">―</button>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.clear' | t" (mousedown)="$event.preventDefault()" (click)="cmd('removeFormat')" [disabled]="disabled">⌫</button>
        <span class="w-px h-5 bg-base-300 mx-1"></span>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.undo' | t" (mousedown)="$event.preventDefault()" (click)="cmd('undo')" [disabled]="disabled">↶</button>
        <button type="button" class="btn btn-xs btn-ghost" [title]="'re.redo' | t" (mousedown)="$event.preventDefault()" (click)="cmd('redo')" [disabled]="disabled">↷</button>
      </div>
      @if (vars.length) {
        <div class="flex flex-wrap items-center gap-1 px-2 py-1 border-b border-base-300 text-xs">
          <span class="opacity-60">{{ 're.vars' | t }}</span>
          @for (v of vars; track v) { <button type="button" class="badge badge-outline badge-sm cursor-pointer" (mousedown)="$event.preventDefault()" (click)="insertVar(v)" [disabled]="disabled">{{ '{' + v + '}' }}</button> }
        </div>
      }
      <div #ed class="ed" [attr.contenteditable]="!disabled" [attr.data-ph]="placeholder" (input)="emit()" (blur)="emit()" (paste)="paste($event)"></div>
    </div>`,
})
export class RichEditor implements AfterViewInit, OnChanges {
  private api = inject(Api);
  @ViewChild('ed') ed!: ElementRef<HTMLDivElement>;
  @Input() value = ''; @Input() vars: string[] = []; @Input() placeholder = ''; @Input() disabled = false;
  @Output() valueChange = new EventEmitter<string>();
  uploading = signal(false);
  colors = ['#111827', '#6b7280', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777'];
  private last = '';

  ngAfterViewInit() { this.set(this.value); }
  ngOnChanges() { if (this.ed && this.value !== this.last) this.set(this.value); }
  private set(v: string) { this.last = v; this.ed.nativeElement.innerHTML = toEditable(v || ''); }
  emit() {
    const html = this.ed.nativeElement.innerHTML.replace(/<a class="btn-msg"/g, '<a class="btn"');
    const plain = this.ed.nativeElement.textContent?.trim() || this.ed.nativeElement.querySelector('img');
    this.last = plain ? RICH + html : '';
    this.valueChange.emit(this.last);
  }
  private focus() { this.ed.nativeElement.focus(); }
  cmd(c: string, arg?: string) { this.focus(); document.execCommand(c, false, arg); this.emit(); }
  block(tag: string) { if (tag) this.cmd('formatBlock', tag); }
  color(c: string) { this.cmd('foreColor', c); (document.activeElement as HTMLElement)?.blur?.(); this.focus(); }
  private html(h: string) { this.cmd('insertHTML', h); }
  link() {
    const url = prompt('https://…', 'https://');
    if (!url || !/^(https?:\/\/|mailto:|tg:\/\/|\{[a-z_]+\})/i.test(url.trim())) return;
    const sel = window.getSelection();
    if (sel && sel.toString()) this.cmd('createLink', url.trim()); else this.html(`<a href="${esc(url.trim())}">${esc(url.trim())}</a>`);
  }
  button() {
    const text = prompt('Texto del botón', 'Renovar ahora'); if (!text) return;
    const url = prompt('Enlace (https://… o una variable como {renew_url})', this.vars.includes('url') ? '{url}' : 'https://'); if (!url) return;
    this.html(`<p><a class="btn-msg" href="${esc(url.trim())}">${esc(text.trim())}</a></p><p><br></p>`);
  }
  insertVar(v: string) { this.cmd('insertText', `{${v}}`); }
  async image(ev: Event) {
    const input = ev.target as HTMLInputElement, f = input.files && input.files[0]; input.value = '';
    if (!f) return;
    if (f.size > 1024 * 1024) { alert('Máx. 1 MB'); return; }
    this.uploading.set(true);
    try { const r: any = await this.api.upload(`/api/msg-design/assets?name=${encodeURIComponent(f.name)}`, f); this.html(`<img src="${esc(r.url)}" alt="">`); }
    catch (e: any) { alert(e?.error?.error || e?.message || 'Error'); }
    finally { this.uploading.set(false); }
  }
  // Pegar: como texto (lo copiado de Word o de una web trae estilos que no sirven en un correo).
  paste(ev: ClipboardEvent) { ev.preventDefault(); const t = ev.clipboardData?.getData('text/plain') || ''; this.cmd('insertText', t); }
}

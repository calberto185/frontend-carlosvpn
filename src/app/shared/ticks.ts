import { Component, input } from '@angular/core';

// ✓ enviado · ✓✓ entregado · ✓✓ azul leído (como en WhatsApp).
@Component({
  selector: 'app-ticks',
  template: `
    @if (status() === 'sent') {
      <svg viewBox="0 0 12 11" width="12" height="11" class="inline-block" style="color:#8696a0" aria-label="sent"><path fill="currentColor" d="M11.1.6 4.6 7.6 1.9 4.9.6 6.2l4 4L12.4 1.9z"/></svg>
    } @else {
      <svg viewBox="0 0 17 11" width="17" height="11" class="inline-block" [style.color]="status() === 'read' ? '#53bdeb' : '#8696a0'" [attr.aria-label]="status()">
        <path fill="currentColor" d="M11.1.6 4.6 7.6 1.9 4.9.6 6.2l4 4L12.4 1.9z"/><path fill="currentColor" d="M15.6.6 9.1 7.6l-.9-.9-1.3 1.4 2.2 2.1L16.9 1.9z"/>
      </svg>
    }`,
  host: { class: 'inline-flex items-center' },
})
export class Ticks { status = input<string>('sent'); }

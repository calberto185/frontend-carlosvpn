import { Component, inject } from '@angular/core';
import { LoadingService } from './loading.service';

const CLS = { success: 'alert-success', warning: 'alert-warning', error: 'alert-error', info: 'alert-info' } as const;

@Component({
  selector: 'app-toast',
  template: `
    @if (ui.loading()) { <progress class="progress progress-primary fixed top-0 inset-x-0 z-[9999] h-1 w-full"></progress> }
    <div class="toast toast-end toast-bottom z-[9998]" aria-live="polite">
      @for (t of ui.toasts(); track t.id) {
        <div class="alert shadow-lg max-w-sm" [class]="cls(t.type)" role="alert">
          <div class="min-w-0"><div class="font-semibold">{{ t.title }}</div>@if (t.message) { <div class="text-xs opacity-80 break-words">{{ t.message }}</div> }</div>
          <button class="btn btn-ghost btn-xs" (click)="ui.dismissToast(t.id)" aria-label="×">✕</button>
        </div>
      }
    </div>`,
})
export class Toast {
  ui = inject(LoadingService);
  cls(t: keyof typeof CLS) { return CLS[t]; }
}

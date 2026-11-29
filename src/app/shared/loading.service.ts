import { Injectable, computed, signal } from '@angular/core';

// Adaptado de LoadingService del frontend anterior: mismos nombres (success/warn/info, showToast) sin la parte de sockets.
export type ToastType = 'success' | 'warning' | 'error' | 'info';
export interface AppToast { id: string; type: ToastType; title: string; message: string; duration?: number; }

@Injectable({ providedIn: 'root' })
export class LoadingService {
  private pending = signal(0);
  readonly loading = computed(() => this.pending() > 0);
  readonly toasts = signal<AppToast[]>([]);

  show() { this.pending.update((n) => n + 1); }
  hide() { this.pending.update((n) => Math.max(0, n - 1)); }

  /** Ejecuta una acción mostrando el indicador de carga. */
  async run<T>(fn: () => Promise<T>): Promise<T> { this.show(); try { return await fn(); } finally { this.hide(); } }

  showToast(t: Omit<AppToast, 'id'>) {
    const id = crypto.randomUUID();
    const item: AppToast = { id, duration: 4000, ...t };
    this.toasts.update((l) => [...l, item]);
    setTimeout(() => this.dismissToast(id), item.duration);
  }
  dismissToast(id: string) { this.toasts.update((l) => l.filter((t) => t.id !== id)); }
  success(title: string, message = '') { this.showToast({ type: 'success', title, message }); }
  warn(title: string, message = '') { this.showToast({ type: 'warning', title, message }); }
  info(title: string, message = '') { this.showToast({ type: 'info', title, message }); }
  error(title: string, message = '') { this.showToast({ type: 'error', title, message, duration: 7000 }); }
}

import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, signal } from '@angular/core';
import { TPipe } from './i18n';

// «Reenviar código» con cuenta atrás: el botón aparece cuando llega `until` (ms). Lo usan el registro, el inicio de
// sesión y la verificación del correo en /completar. El servidor manda el tiempo de espera (wait_s) y los límites.
@Component({
  selector: 'p-resend',
  imports: [TPipe],
  template: `
    <div class="text-center text-sm">
      @if (secs() > 0) { <span class="opacity-60">{{ 'rs.in' | t }} {{ secs() }} s</span> }
      @else { <button type="button" class="btn btn-link btn-sm" [disabled]="busy" (click)="go.emit()">🔁 {{ 'rs.btn' | t }}</button> }
    </div>`,
})
export class Resend implements OnInit, OnDestroy {
  @Input() until = 0; @Input() busy = false; @Output() go = new EventEmitter<void>();
  now = signal(Date.now()); private t: any = null;
  ngOnInit() { this.t = setInterval(() => this.now.set(Date.now()), 1000); }
  ngOnDestroy() { if (this.t) clearInterval(this.t); }
  secs() { return Math.max(0, Math.ceil((this.until - this.now()) / 1000)); }
}
// Hasta cuándo esperar a partir de la respuesta (o del error) del servidor.
export const waitUntil = (s: number | undefined, def = 60) => Date.now() + (Number(s) > 0 ? Number(s) : def) * 1000;
// Texto del error de reenvío (null si no es de reenvío).
export function resendError(e: any, t: (k: string) => string): string | null {
  if (e?.code === 'too_many') return t('rs.tooMany').replace('{n}', String(Math.max(1, Math.ceil((Number(e.body?.wait_s) || 60) / 60))));
  if (e?.code === 'resend_wait') return t('rs.wait');
  return null;
}

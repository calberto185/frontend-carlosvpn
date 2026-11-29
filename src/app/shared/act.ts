import { Injectable, inject } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { LoadingService } from './loading.service';

/** Ejecuta una acción con indicador de carga y avisos. Devuelve undefined si falló (el error ya se mostró). */
@Injectable({ providedIn: 'root' })
export class Act {
  private ui = inject(LoadingService);
  private i18n = inject(I18n);
  async run<T>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> {
    try { const r = await this.ui.run(fn); if (ok) this.ui.success(this.i18n.t(ok)); return r; }
    catch (e: any) {
      this.ui.error(e?.status === 403 ? this.i18n.t('common.forbidden') : this.i18n.t('common.error'), e?.status === 403 ? '' : String(e?.message || ''));
      return undefined;
    }
  }
  async copy(text: string) {
    try { await navigator.clipboard.writeText(text); this.ui.success(this.i18n.t('common.copied')); } catch { this.ui.warn(text); }
  }
}

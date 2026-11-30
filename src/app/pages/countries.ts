import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { TPipe } from '../i18n/i18n';

// Bandera a partir del código ISO (letras indicadoras regionales); no hacen falta imágenes.
const flag = (code: string) => String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));

@Component({
  selector: 'app-countries',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-1"><h1 class="text-2xl grow">{{ 'ctry.title' | t }} <span class="text-sm opacity-60">({{ shown().length }}/{{ list().length }})</span></h1>
      <label class="label cursor-pointer gap-2"><input type="checkbox" class="checkbox checkbox-sm" [ngModel]="onlyActive()" (ngModelChange)="onlyActive.set($event)" /><span class="label-text">{{ 'ctry.onlyActive' | t }}</span></label>
      <input class="input input-bordered input-sm w-48" [placeholder]="'common.search' | t" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
    <p class="text-sm opacity-70 mb-3">{{ 'ctry.hint' | t }}</p>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr><th></th><th>{{ 'ctry.code' | t }}</th><th>{{ 'common.name' | t }}</th><th>{{ 'ctry.native' | t }}</th><th>{{ 'ctry.currency' | t }}</th><th>{{ 'ctry.enabled' | t }}</th><th>{{ 'ctry.visible' | t }}</th></tr></thead>
        <tbody>
          @for (c of shown(); track c.code) {
            <tr [class.opacity-50]="!c.active">
              <td class="text-xl">{{ flag(c.code) }}</td><td class="mono">{{ c.code }}</td><td>{{ c.name }}</td><td class="opacity-70">{{ c.native }}</td>
              <td><select class="select select-bordered select-xs" [disabled]="!canEdit()" [ngModel]="c.currency" (ngModelChange)="patch(c, { currency: $event })">
                @for (x of currencies(); track x) { <option [value]="x">{{ x }}</option> }</select></td>
              <td><input type="checkbox" class="toggle toggle-success toggle-sm" [disabled]="!canEdit()" [ngModel]="c.active" (ngModelChange)="patch(c, { active: $event })" /></td>
              <td><input type="checkbox" class="toggle toggle-sm" [disabled]="!canEdit()" [ngModel]="c.visible" (ngModelChange)="patch(c, { visible: $event })" /></td>
            </tr>
          } @empty { <tr><td colspan="7" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>`,
})
export class Countries implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth);
  flag = flag;
  list = signal<any[]>([]); currencies = signal<string[]>([]); q = signal(''); onlyActive = signal(false);
  canEdit = () => this.auth.can('settings/countries', 'update');
  shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.list().filter((c) => (!this.onlyActive() || c.active) && (!q || [c.code, c.name, c.native, c.currency].some((x) => String(x || '').toLowerCase().includes(q))));
  });

  ngOnInit() { this.load(); }
  async load() {
    const r = await this.act.run(() => this.api.get('/api/countries'));
    if (r) { this.list.set(r.countries); this.currencies.set(r.currencies); }
  }
  async patch(c: any, change: Record<string, unknown>) {
    const r = await this.act.run(() => this.api.patch(`/api/countries/${c.code}`, change));
    // Si falla, se recarga para que el interruptor vuelva a mostrar lo que realmente hay guardado.
    if (r) this.list.update((l) => l.map((x) => (x.code === c.code ? r.country : x))); else this.load();
  }
}

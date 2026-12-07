import { Component, inject } from '@angular/core';
import { Session } from './core/session';
import { RouterOutlet } from '@angular/router';

@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />' })
export class App {
  // Código de referido que llega en la URL (o dentro de ?next=): se guarda para el alta o la primera compra.
  private s = inject(Session);
  constructor() {
    this.s.loadInfo(); // marca y tema
    try {
      const q = new URLSearchParams(location.search), next = q.get('next') || '';
      const ref = q.get('ref') || new URLSearchParams(next.includes('?') ? next.slice(next.indexOf('?')) : '').get('ref');
      if (ref && /^[A-Za-z0-9_-]{4,16}$/.test(ref)) localStorage.setItem('cvpn_ref', ref.toUpperCase());
    } catch { /* sin almacenamiento */ }
  }
}

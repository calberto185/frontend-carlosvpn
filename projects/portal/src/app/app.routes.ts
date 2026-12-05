import { Routes } from '@angular/router';
import { sessionGuard } from './core/session';

// Área de clientes: entrar, crear contraseña (enlace del bot) y, con sesión, Mi VPN / Soporte / Pagos / Cuenta.
export const routes: Routes = [
  { path: 'entrar', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  { path: 'activar', loadComponent: () => import('./pages/activate').then((m) => m.Activate) },
  {
    path: '', canActivate: [sessionGuard], loadComponent: () => import('./pages/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/vpn').then((m) => m.Vpn) },
      { path: 'soporte', loadComponent: () => import('./pages/support').then((m) => m.Support) },
      { path: 'pagos', loadComponent: () => import('./pages/payments').then((m) => m.Payments) },
      { path: 'cuenta', loadComponent: () => import('./pages/account').then((m) => m.Account) },
    ],
  },
  { path: '**', redirectTo: '' },
];

import { Routes } from '@angular/router';
import { contactsGuard, mustChangeGuard, sessionGuard } from './core/session';

// Área de clientes: entrar, registrarse, recuperar la clave, crear contraseña (enlace) y, con sesión, Mi VPN / Soporte / Pagos / Cuenta.
// Con una clave temporal del admin, antes de nada: /clave (cambio obligatorio).
export const routes: Routes = [
  { path: 'verificar', loadComponent: () => import('./pages/verify').then((m) => m.VerifyPage) }, // pública: verificar comprobantes
  { path: 'apps', loadComponent: () => import('./pages/apps').then((m) => m.AppsPage) }, // pública: descargas por plataforma
  { path: 'entrar', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  { path: 'activar', loadComponent: () => import('./pages/activate').then((m) => m.Activate) },
  { path: 'registro', loadComponent: () => import('./pages/signup').then((m) => m.Signup) },
  { path: 'recuperar', data: { recover: true }, loadComponent: () => import('./pages/signup').then((m) => m.Signup) },
  { path: 'legal/:kind', loadComponent: () => import('./pages/legal').then((m) => m.Legal) }, // pública
  { path: 'completar', canActivate: [contactsGuard], loadComponent: () => import('./pages/complete').then((m) => m.CompleteContacts) }, // faltan datos de contacto
  { path: 'clave', canActivate: [mustChangeGuard], loadComponent: () => import('./pages/change-password').then((m) => m.ChangePassword) },
  {
    path: '', canActivate: [sessionGuard], loadComponent: () => import('./pages/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/vpn').then((m) => m.Vpn) },
      { path: 'soporte', loadComponent: () => import('./pages/support').then((m) => m.Support) },
      { path: 'pagos', loadComponent: () => import('./pages/payments').then((m) => m.Payments) },
      { path: 'aplicaciones', data: { embedded: true }, loadComponent: () => import('./pages/apps').then((m) => m.AppsPage) },
      { path: 'falla', loadComponent: () => import('./pages/panic').then((m) => m.PanicPage) },
      { path: 'avisos', loadComponent: () => import('./pages/notices').then((m) => m.NoticesPage) },
      { path: 'cuenta', loadComponent: () => import('./pages/account').then((m) => m.Account) },
      { path: 'comprar', loadComponent: () => import('./pages/buy').then((m) => m.Buy) },
      { path: 'pedido/:id', loadComponent: () => import('./pages/order').then((m) => m.Order) },
    ],
  },
  { path: '**', redirectTo: '' },
];

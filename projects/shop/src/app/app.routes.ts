import { Routes } from '@angular/router';

// Tienda pública: catálogo por país, detalle de un plan y carrito. El pago se hace en el área de clientes (mivpn).
export const routes: Routes = [
  {
    path: '', loadComponent: () => import('./pages/layout').then((m) => m.Layout),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/catalog').then((m) => m.Catalog) },
      { path: 'plan/:id', loadComponent: () => import('./pages/plan').then((m) => m.PlanDetail) },
      { path: 'carrito', loadComponent: () => import('./pages/cart').then((m) => m.CartPage) },
      { path: 'faq', loadComponent: () => import('./pages/faq').then((m) => m.Faq) },
      { path: 'legal/:kind', loadComponent: () => import('./pages/legal').then((m) => m.Legal) },
    ],
  },
  { path: '**', redirectTo: '' },
];

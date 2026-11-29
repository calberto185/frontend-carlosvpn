import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(Auth), router = inject(Router);
  return (await auth.ensure()) ? true : router.parseUrl('/login');
};

export const permGuard = (key: string): CanActivateFn => async () => {
  const auth = inject(Auth), router = inject(Router);
  if (!(await auth.ensure())) return router.parseUrl('/login');
  return auth.can(key, 'view') ? true : router.parseUrl('/');
};

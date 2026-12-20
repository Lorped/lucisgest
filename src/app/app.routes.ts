import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./login/login').then((m) => m.Login),
  },
  {
    path: 'gestione',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      return (await auth.restoreSession()) ? true : router.createUrlTree(['/login']);
    }],
    loadComponent: () => import('./gestione/gestione').then((m) => m.Gestione),
  },
  { path: '', pathMatch: 'full', redirectTo: 'gestione' },
  { path: '**', redirectTo: 'gestione' },
];

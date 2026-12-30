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
    path: 'creaevento',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'amministratore' ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./creaevento/creaevento').then((m) => m.Creaevento),
  },
  {
    path: 'gestionecampi',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'gestore' || auth.user()?.ruolo === 'amministratore'
        ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./gestionecampi/gestionecampi').then((m) => m.Gestionecampi),
  },
  {
    path: 'gestioneutenti',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'gestore' || auth.user()?.ruolo === 'amministratore'
        ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./gestioneutenti/gestioneutenti').then((m) => m.Gestioneutenti),
  },
  {
    path: 'gestionemessaggi',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'gestore' || auth.user()?.ruolo === 'amministratore'
        ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./gestionemessaggi/gestionemessaggi').then((m) => m.Gestionemessaggi),
  },
  {
    path: 'gestionepassword',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'gestore' || auth.user()?.ruolo === 'amministratore'
        ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./gestionepassword/gestionepassword').then((m) => m.Gestionepassword),
  },
  {
    path: 'gestioneoggetti',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'gestore' || auth.user()?.ruolo === 'amministratore'
        ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./gestioneoggetti/gestioneoggetti').then((m) => m.Gestioneoggetti),
  },
  {
    path: 'prestampa',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'gestore' || auth.user()?.ruolo === 'amministratore'
        ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./prestampa/prestampa').then((m) => m.Prestampa),
  },
  {
    path: 'modificaoggetto/:id',
    canActivate: [async () => {
      const auth = inject(AuthService);
      const router = inject(Router);
      if (!await auth.restoreSession()) return router.createUrlTree(['/login']);
      return auth.user()?.ruolo === 'gestore' || auth.user()?.ruolo === 'amministratore'
        ? true : router.createUrlTree(['/gestione']);
    }],
    loadComponent: () => import('./modificaoggetto/modificaoggetto').then((m) => m.Modificaoggetto),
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

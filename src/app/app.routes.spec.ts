import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { Gestione } from './gestione/gestione';
import { routes } from './app.routes';

describe('Accesso alla creazione eventi', () => {
  it('consente solo agli amministratori autenticati', async () => {
    const auth = {
      user: signal<{ id: number; userid: string; ruolo: 'amministratore' | 'gestore' } | null>(null),
      restoreSession: vi.fn(),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
    const router = TestBed.inject(Router);
    const guard = routes.find((route) => route.path === 'creaevento')!.canActivate![0] as CanActivateFn;
    const run = () => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

    auth.restoreSession.mockResolvedValue(false);
    expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/login');
    auth.restoreSession.mockResolvedValue(true);
    auth.user.set({ id: 1, userid: 'manager', ruolo: 'gestore' });
    expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/gestione');
    auth.user.set({ id: 2, userid: 'admin', ruolo: 'amministratore' });
    expect(await run()).toBe(true);
  });

  describe('Menu gestionale', () => {
    it('mostra Gestione campi sia agli amministratori sia ai gestori', () => {
      const auth = {
        user: signal<{ id: number; userid: string; ruolo: 'amministratore' | 'gestore' }>({
          id: 1, userid: 'admin', ruolo: 'amministratore',
        }),
        error: signal(''),
      };
      TestBed.configureTestingModule({ imports: [Gestione], providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
      const fixture = TestBed.createComponent(Gestione);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('a[href="/gestionecampi"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/gestioneoggetti"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/prestampa"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/gestioneutenti"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/gestionemessaggi"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/gestionepassword"]')).not.toBeNull();
      auth.user.set({ id: 2, userid: 'gestore', ruolo: 'gestore' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('a[href="/gestionecampi"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/gestioneoggetti"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/gestioneutenti"]')).not.toBeNull();
    });

    it('riserva la gestione utenti a gestori e amministratori autenticati', async () => {
      const auth = {
        user: signal<{ id: number; userid: string; ruolo: string } | null>(null),
        restoreSession: vi.fn(),
      };
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
      const router = TestBed.inject(Router);
      const guard = routes.find((route) => route.path === 'gestioneutenti')!.canActivate![0] as CanActivateFn;
      const run = () => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

      auth.restoreSession.mockResolvedValue(false);
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/login');
      auth.restoreSession.mockResolvedValue(true);
      auth.user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 2, userid: 'gestore', ruolo: 'gestore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 3, userid: 'altro', ruolo: 'altro' });
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/gestione');
    });

    it('riserva la gestione messaggi a gestori e amministratori autenticati', async () => {
      const auth = {
        user: signal<{ id: number; userid: string; ruolo: string } | null>(null),
        restoreSession: vi.fn(),
      };
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
      const router = TestBed.inject(Router);
      const guard = routes.find((route) => route.path === 'gestionemessaggi')!.canActivate![0] as CanActivateFn;
      const run = () => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
      auth.restoreSession.mockResolvedValue(false);
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/login');
      auth.restoreSession.mockResolvedValue(true);
      auth.user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 2, userid: 'gestore', ruolo: 'gestore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 3, userid: 'altro', ruolo: 'altro' });
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/gestione');
    });

    it('riserva la gestione oggetti a gestori e amministratori autenticati', async () => {
      const auth = {
        user: signal<{ id: number; userid: string; ruolo: string } | null>(null),
        restoreSession: vi.fn(),
      };
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
      const router = TestBed.inject(Router);
      const guard = routes.find((route) => route.path === 'gestioneoggetti')!.canActivate![0] as CanActivateFn;
      const run = () => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

      auth.restoreSession.mockResolvedValue(false);
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/login');
      auth.restoreSession.mockResolvedValue(true);
      auth.user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 2, userid: 'gestore', ruolo: 'gestore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 3, userid: 'altro', ruolo: 'altro' });
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/gestione');
    });

    it('riserva la prestampa a gestori e amministratori autenticati', async () => {
      const auth = {
        user: signal<{ id: number; userid: string; ruolo: string } | null>(null),
        restoreSession: vi.fn(),
      };
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
      const router = TestBed.inject(Router);
      const guard = routes.find((route) => route.path === 'prestampa')!.canActivate![0] as CanActivateFn;
      const run = () => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

      auth.restoreSession.mockResolvedValue(false);
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/login');
      auth.restoreSession.mockResolvedValue(true);
      auth.user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 2, userid: 'gestore', ruolo: 'gestore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 3, userid: 'altro', ruolo: 'altro' });
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/gestione');
    });

    it('riserva la gestione password a gestori e amministratori autenticati', async () => {
      const auth = {
        user: signal<{ id: number; userid: string; ruolo: string } | null>(null),
        restoreSession: vi.fn(),
      };
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
      const router = TestBed.inject(Router);
      const guard = routes.find((route) => route.path === 'gestionepassword')!.canActivate![0] as CanActivateFn;
      const run = () => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

      auth.restoreSession.mockResolvedValue(false);
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/login');
      auth.restoreSession.mockResolvedValue(true);
      auth.user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 2, userid: 'gestore', ruolo: 'gestore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 3, userid: 'altro', ruolo: 'altro' });
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/gestione');
    });
  });

  describe('Accesso alla gestione campi', () => {
    it('consente a gestori e amministratori autenticati', async () => {
      const auth = {
        user: signal<{ id: number; userid: string; ruolo: 'amministratore' | 'gestore' } | null>(null),
        restoreSession: vi.fn(),
      };
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
      const router = TestBed.inject(Router);
      const guard = routes.find((route) => route.path === 'gestionecampi')!.canActivate![0] as CanActivateFn;
      const run = () => TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

      auth.restoreSession.mockResolvedValue(false);
      expect(router.serializeUrl(await run() as ReturnType<Router['createUrlTree']>)).toBe('/login');
      auth.restoreSession.mockResolvedValue(true);
      auth.user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
      expect(await run()).toBe(true);
      auth.user.set({ id: 2, userid: 'gestore', ruolo: 'gestore' });
      expect(await run()).toBe(true);
    });
  });
});

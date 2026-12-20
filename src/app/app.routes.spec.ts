import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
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
});

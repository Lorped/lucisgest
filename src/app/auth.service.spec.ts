import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;
  const user = { id: 1, userid: 'gestore', ruolo: 'gestore' as const };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('indicates whether a user is logged in', () => {
    expect(service.isLoggedIn()).toBe(false);

    service.user.set(user);
    expect(service.isLoggedIn()).toBe(true);

    service.user.set(null);
    expect(service.isLoggedIn()).toBe(false);
  });

  it('authenticates and retains only the returned user', async () => {
    const result = service.login('gestore', 'password');
    const request = http.expectOne('/lucisgest-api/auth.php');
    expect(request.request.body).toEqual({ userid: 'gestore', password: 'password' });
    request.flush({ user });
    expect(await result).toBe(true);
    expect(service.user()).toEqual(user);
  });

  it('reports invalid credentials and server failures differently', async () => {
    const invalid = service.login('gestore', 'wrong');
    http.expectOne('/lucisgest-api/auth.php').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await invalid).toBe(false);
    expect(service.error()).toContain('non validi');

    const failure = service.login('gestore', 'password');
    http.expectOne('/lucisgest-api/auth.php').flush({}, { status: 503, statusText: 'Unavailable' });
    expect(await failure).toBe(false);
    expect(service.error()).toContain('non disponibile');
  });

  it('reports a suspended event without logging the manager in', async () => {
    const result = service.login('gestore', 'password');
    http.expectOne('/lucisgest-api/auth.php').flush(
      { code: 'EVENTO_ONHOLD' },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(await result).toBe(false);
    expect(service.user()).toBeNull();
    expect(service.error()).toContain('evento associato è in sospeso');
  });

  it('restores a session and clears it when it has expired', async () => {
    const restored = service.restoreSession();
    http.expectOne('/lucisgest-api/auth.php').flush({ user });
    expect(await restored).toBe(true);
    expect(service.user()).toEqual(user);

    const expired = service.restoreSession();
    http.expectOne('/lucisgest-api/auth.php').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await expired).toBe(false);
    expect(service.user()).toBeNull();
    expect(service.error()).toBe('');
  });

  it('clears the user only after successful logout', async () => {
    service.user.set(user);
    const failed = service.logout();
    http.expectOne('/lucisgest-api/auth.php?action=logout').flush({}, { status: 500, statusText: 'Error' });
    expect(await failed).toBe(false);
    expect(service.user()).toEqual(user);
    expect(service.error()).toContain('Impossibile uscire');

    const success = service.logout();
    http.expectOne('/lucisgest-api/auth.php?action=logout').flush({ ok: true });
    expect(await success).toBe(true);
    expect(service.user()).toBeNull();
  });
});

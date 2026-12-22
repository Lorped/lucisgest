import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatSelect } from '@angular/material/select';
import { provideRouter } from '@angular/router';
import { Creaevento } from './creaevento';

describe('Creaevento', () => {
  let http: HttpTestingController;
  const evento = { id: 7, nome: 'Festival', gestore: 'gestore7', status: 'attivo' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Creaevento],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function setup() {
    const fixture = TestBed.createComponent(Creaevento);
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [evento], prossimo: 8 });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function input(element: HTMLInputElement, value: string) {
    element.value = value;
    element.dispatchEvent(new Event('input'));
  }

  it('toggles each password independently without changing its value', async () => {
    const fixture = await setup();
    const root: HTMLElement = fixture.nativeElement;
    const createPassword = root.querySelector<HTMLInputElement>('#password')!;
    const resetPassword = root.querySelector<HTMLInputElement>('#new-password')!;
    const createToggle = root.querySelector<HTMLButtonElement>('[aria-controls="password"]')!;
    const resetToggle = root.querySelector<HTMLButtonElement>('[aria-controls="new-password"]')!;
    input(createPassword, 'prima');
    input(resetPassword, 'seconda');

    expect(createPassword.type).toBe('password');
    expect(resetPassword.type).toBe('password');
    createToggle.click();
    fixture.detectChanges();
    expect(createPassword.type).toBe('text');
    expect(resetPassword.type).toBe('password');
    expect(createToggle.getAttribute('aria-pressed')).toBe('true');

    resetToggle.click();
    createToggle.click();
    fixture.detectChanges();
    expect(createPassword.type).toBe('password');
    expect(resetPassword.type).toBe('text');
    expect(createPassword.value).toBe('prima');
    expect(resetPassword.value).toBe('seconda');
  });

  it('creates an event with the actual-number default manager and accepts a custom one', async () => {
    const fixture = await setup();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLInputElement>('#gestore')?.value).toBe('gestore8');
    input(root.querySelector<HTMLInputElement>('#nome')!, 'Nuovo');
    input(root.querySelector<HTMLInputElement>('#password')!, 'password');
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/eventi.php');
    expect(request.request.body).toEqual({ action: 'create', nome: 'Nuovo', gestore: '', password: 'password' });
    request.flush({ id: 9, gestore: 'gestore9' });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [evento], prossimo: 10 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Gestore: gestore9');
    expect(root.querySelector<HTMLInputElement>('#password')?.value).toBe('');

    input(root.querySelector<HTMLInputElement>('#nome')!, 'Altro');
    input(root.querySelector<HTMLInputElement>('#gestore')!, 'personalizzato');
    input(root.querySelector<HTMLInputElement>('#password')!, 'password');
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const custom = http.expectOne('/lucisgest-api/eventi.php');
    expect(custom.request.body.gestore).toBe('personalizzato');
    custom.flush({ error: 'Nome evento o utente già utilizzato' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('già utilizzato');
  });

  it('updates status, restores it on failure, and resets the selected manager password', async () => {
    const fixture = await setup();
    const root: HTMLElement = fixture.nativeElement;
    const toggle = root.querySelector<HTMLButtonElement>('mat-slide-toggle button')!;
    toggle.click();
    let request = http.expectOne('/lucisgest-api/eventi.php');
    expect(request.request.body).toEqual({ action: 'status', id: 7, status: 'onhold' });
    request.flush({ error: 'Unavailable' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    toggle.click();
    request = http.expectOne('/lucisgest-api/eventi.php');
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    toggle.click();
    request = http.expectOne('/lucisgest-api/eventi.php');
    expect(request.request.body).toEqual({ action: 'status', id: 7, status: 'attivo' });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    const select = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect;
    select.value = 7;
    input(root.querySelector<HTMLInputElement>('#new-password')!, 'nuova');
    root.querySelectorAll<HTMLFormElement>('form')[1].dispatchEvent(new Event('submit'));
    request = http.expectOne('/lucisgest-api/eventi.php');
    expect(request.request.body).toEqual({ action: 'password', id: 7, password: 'nuova' });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector<HTMLInputElement>('#new-password')?.value).toBe('');
    expect(root.textContent).toContain('Password del gestore reimpostata');
  });
});

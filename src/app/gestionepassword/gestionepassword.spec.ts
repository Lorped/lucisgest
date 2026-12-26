import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth.service';
import { Gestionepassword } from './gestionepassword';

describe('Gestionepassword', () => {
  let http: HttpTestingController;

  function setup(role: 'gestore' | 'amministratore') {
    TestBed.configureTestingModule({
      imports: [Gestionepassword],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(AuthService).user.set({ id: 1, userid: role, ruolo: role });
    http = TestBed.inject(HttpTestingController);
    return TestBed.createComponent(Gestionepassword);
  }

  afterEach(() => http.verify());

  it('seleziona il personaggio, mostra la password e invia il reset individuale', async () => {
    const fixture = setup('gestore');
    http.expectOne('/lucisgest-api/password.php').flush({
      evento: 'Festival', schede: [{ id: '18446744073709551615', nome_personaggio: 'Ada', userid: 'ev1-id1' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Ada — ev1-id1' });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Userid: ev1-id1');
    const password = root.querySelector<HTMLInputElement>('#new-password')!;
    expect(password.type).toBe('password');
    root.querySelector<HTMLButtonElement>('[aria-label="Mostra password"]')!.click();
    fixture.detectChanges();
    expect(password.type).toBe('text');
    password.value = 'nuova password';
    password.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/password.php');
    expect(request.request.body).toEqual({ action: 'single', id: '18446744073709551615', password: 'nuova password' });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(password.value).toBe('');
    expect(password.type).toBe('password');
    expect(root.textContent).toContain('Password del personaggio reimpostata.');
  });

  it('richiede conferma e mostra solo le password restituite dal reset collettivo', async () => {
    const fixture = setup('gestore');
    http.expectOne('/lucisgest-api/password.php').flush({
      evento: 'Festival', schede: [{ id: '1', nome_personaggio: 'Ada', userid: 'ev1-id1' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const button = Array.from(root.querySelectorAll('button'))
      .find((item) => item.textContent?.includes('Reimposta tutte le password'))!;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    button.click();
    http.expectNone('/lucisgest-api/password.php');
    button.click();
    expect(confirm).toHaveBeenCalledTimes(2);
    const request = http.expectOne('/lucisgest-api/password.php');
    expect(request.request.body).toEqual({ action: 'all' });
    request.flush({ passwords: [{ userid: 'ev1-id1', password: 'ev1-id1-0042' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('ev1-id1-0042');
    confirm.mockRestore();
  });

  it('blocca password oltre 72 byte e segnala un reset dall’esito incerto', async () => {
    const fixture = setup('gestore');
    http.expectOne('/lucisgest-api/password.php').flush({
      evento: 'Festival', schede: [{ id: '1', nome_personaggio: 'Ada', userid: 'ev1-id1' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Ada — ev1-id1' });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const password = root.querySelector<HTMLInputElement>('#new-password')!;
    const submit = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    password.value = 'é'.repeat(37);
    password.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);
    password.value = 'valida';
    password.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne('/lucisgest-api/password.php').error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('potrebbero essere già state modificate');
  });

  it('isola i risultati quando un amministratore cambia evento', async () => {
    const fixture = setup('amministratore');
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 1, nome: 'Uno' }, { id: 2, nome: 'Due' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Uno' });
    http.expectOne('/lucisgest-api/password.php?id_evento=1').flush({
      evento: 'Uno', schede: [{ id: '1', nome_personaggio: 'Ada', userid: 'ev1-id1' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    Array.from(root.querySelectorAll('button'))
      .find((item) => item.textContent?.includes('Reimposta tutte le password'))!.click();
    const request = http.expectOne('/lucisgest-api/password.php');
    expect(request.request.body).toEqual({ action: 'all', id_evento: 1 });
    request.flush({ passwords: [{ userid: 'ev1-id1', password: 'ev1-id1-0042' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    await select.clickOptions({ text: 'Due' });
    expect(root.textContent).not.toContain('ev1-id1-0042');
    http.expectOne('/lucisgest-api/password.php?id_evento=2').flush({ evento: 'Due', schede: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Nessun personaggio disponibile.');
    confirm.mockRestore();
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth.service';
import { Gestioneoggetti } from './gestioneoggetti';

describe('Gestioneoggetti', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Gestioneoggetti],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    http.verify();
  });

  function setValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
    element.value = value;
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input'));
  }

  it('carica gli oggetti del gestore e crea solo con nome e descrizione validi', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'gestore', ruolo: 'gestore' });
    const fixture = TestBed.createComponent(Gestioneoggetti);
    http.expectOne('/lucisgest-api/oggetti.php').flush({ evento: 'Festival', oggetti: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Festival');
    expect(root.textContent).toContain('Nessun oggetto definito.');
    const submit = root.querySelector<HTMLButtonElement>('[type=submit]')!;
    setValue(root.querySelector<HTMLInputElement>('#nome')!, '  Lanterna  ');
    setValue(root.querySelector<HTMLTextAreaElement>('#descrizione')!, '  ');
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);
    setValue(root.querySelector<HTMLTextAreaElement>('#descrizione')!, '  Una luce  ');
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({ nome: 'Lanterna', descrizione: 'Una luce' });
    request.flush({ id: 7, barcode: '123456789012' });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/oggetti.php').flush({
      evento: 'Festival', oggetti: [{ id: 7, nome: 'Lanterna', descrizione: 'Una luce', barcode: '123456789012' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Oggetto creato.');
    expect(root.textContent).toContain('123456789012');
  });

  it('richiede la selezione amministrativa e protegge le modifiche non salvate', async () => {
    TestBed.inject(AuthService).user.set({ id: 2, userid: 'admin', ruolo: 'amministratore' });
    const fixture = TestBed.createComponent(Gestioneoggetti);
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 1, nome: 'Uno' }, { id: 2, nome: 'Due' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    http.expectNone('/lucisgest-api/oggetti.php');
    const select = root.querySelector<HTMLSelectElement>('#selected-event')!;
    setValue(select, '1');
    http.expectOne('/lucisgest-api/oggetti.php?id_evento=1').flush({ evento: 'Uno', oggetti: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Lanterna');
    fixture.detectChanges();
    expect(select.disabled).toBe(true);
    setValue(select, '2');
    expect(select.value).toBe('1');
    http.expectNone('/lucisgest-api/oggetti.php?id_evento=2');
    root.querySelector<HTMLButtonElement>('.actions button[type=button]')!.click();
    fixture.detectChanges();
    setValue(select, '2');
    http.expectOne('/lucisgest-api/oggetti.php?id_evento=2').flush({ evento: 'Due', oggetti: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Libro');
    setValue(root.querySelector<HTMLTextAreaElement>('#descrizione')!, 'Antico');
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({ id_evento: 2, nome: 'Libro', descrizione: 'Antico' });
    request.flush({ error: 'Errore di salvataggio' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Errore di salvataggio');
    expect(root.querySelector<HTMLInputElement>('#nome')!.value).toBe('Libro');
  });

  it('elimina solo dopo conferma e ricarica la lista', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'gestore', ruolo: 'gestore' });
    const fixture = TestBed.createComponent(Gestioneoggetti);
    http.expectOne('/lucisgest-api/oggetti.php').flush({
      evento: 'Festival', oggetti: [{ id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    root.querySelector<HTMLButtonElement>('.delete')!.click();
    http.expectNone('/lucisgest-api/oggetti.php');
    root.querySelector<HTMLButtonElement>('.delete')!.click();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('opzioni associate'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({ action: 'delete', id: 7 });
    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/oggetti.php').flush({ evento: 'Festival', oggetti: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Oggetto eliminato.');
    expect(root.querySelector('.delete')).toBeNull();
  });
});

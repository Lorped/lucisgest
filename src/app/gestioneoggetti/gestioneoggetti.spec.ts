import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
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
      evento: 'Festival', oggetti: [{
        id: 7, nome: 'Lanterna', descrizione: 'Una luce', barcode: '123456789012',
        domanda: null, r1: null, r2: null, opzioni: [],
      }],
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
      evento: 'Festival', oggetti: [{
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, opzioni: [],
      }],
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

  it('apre la gestione dell’oggetto con l’evento selezionato', async () => {
    TestBed.inject(AuthService).user.set({ id: 2, userid: 'admin', ruolo: 'amministratore' });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Gestioneoggetti);
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 4, nome: 'Festival' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    setValue(root.querySelector<HTMLSelectElement>('#selected-event')!, '4');
    http.expectOne('/lucisgest-api/oggetti.php?id_evento=4').flush({
      evento: 'Festival', oggetti: [{
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, opzioni: [],
      }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[aria-label="Gestisci Libro"]')!.click();
    expect(navigate).toHaveBeenCalledWith(['/modificaoggetto', 7], { queryParams: { id_evento: 4 } });
  });

  it('ripristina l’evento selezionato al ritorno dalla modifica', async () => {
    vi.spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap, 'get').mockReturnValue('4');
    TestBed.inject(AuthService).user.set({ id: 2, userid: 'admin', ruolo: 'amministratore' });
    const fixture = TestBed.createComponent(Gestioneoggetti);
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 4, nome: 'Festival' }] });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/oggetti.php?id_evento=4').flush({ evento: 'Festival', oggetti: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLSelectElement>('#selected-event')!.value).toBe('4');
    expect(root.textContent).toContain('Nessun oggetto definito.');
  });

  it('mostra le informazioni del gruppo senza il pulsante di cancellazione', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'gestore', ruolo: 'gestore' });
    const fixture = TestBed.createComponent(Gestioneoggetti);
    http.expectOne('/lucisgest-api/oggetti.php').flush({
      evento: 'Festival',
      oggetti: [{
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null, opzioni: [],
        frammento: {
          id: 5, nome: 'Tesoro', completamento: 'Apri il passaggio',
          membri: [{ id: 7, nome: 'Libro' }, { id: 8, nome: 'Lanterna' }],
        },
      }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const summary = root.querySelector('.fragment-row')!;
    expect(summary.textContent).toContain('Appartenenza al gruppo: Tesoro');
    expect(summary.textContent).toContain('Lanterna');
    expect(summary.textContent).toContain('Completamento: Apri il passaggio');
    expect(summary.querySelector('button')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('[aria-label="Elimina Libro"]')!.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('[aria-label="Gestisci Libro"]')!.disabled).toBe(false);
  });

  it('mostra opzioni, domanda ed enigma dopo le opzioni solo per gli oggetti valorizzati', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'gestore', ruolo: 'gestore' });
    const fixture = TestBed.createComponent(Gestioneoggetti);
    http.expectOne('/lucisgest-api/oggetti.php').flush({
      evento: 'Festival',
      oggetti: [
        {
          id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
          domanda: 'È antico?', r1: 'Sì', r2: 'No',
          enigma: 'Trova la chiave', soluzione: 'Nel cassetto', premio: 'Una moneta',
          opzioni: [
            { id: 1, id_campo: 4, campo: 'Forza', tipo: 'N', valore: 0, testo: 'Apri la porta' },
            { id: 2, id_campo: 5, campo: 'Coraggioso', tipo: 'A', valore: 1, testo: 'Entra' },
            { id: 3, id_campo: 6, campo: 'Colore', tipo: 'L', valore: 2, valore_etichetta: 'Blu', testo: 'Scegli' },
            { id: 4, id_campo: 7, campo: 'Bonus', tipo: 'O', valore: 3, testo: 'Aggiungi punti' },
          ],
        },
        {
          id: 8, nome: 'Lanterna', descrizione: 'Una luce', barcode: '123456789013',
          domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null, opzioni: [],
        },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const rows = root.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect(rows.length).toBe(8);
    expect(rows[0].textContent).toContain('Libro');
    expect(rows[0].querySelectorAll('td').length).toBe(5);
    expect(rows[1].textContent).toContain('Forza');
    expect(rows[1].textContent).toContain('Valore: 0');
    expect(rows[1].textContent).toContain('Apri la porta');
    expect(rows[2].textContent).toContain('Coraggioso');
    expect(rows[2].textContent).toContain('Valore: Sì');
    expect(rows[2].textContent).toContain('Entra');
    expect(rows[3].textContent).toContain('Colore');
    expect(rows[3].textContent).toContain('Valore: Blu');
    expect(rows[3].textContent).toContain('Scegli');
    expect(rows[4].textContent).toContain('Bonus');
    expect(rows[4].textContent).toContain('Valore: 3');
    expect(rows[4].textContent).toContain('Aggiungi punti');
    expect(rows[5].querySelector('.question-details')?.textContent).toContain('Domanda: È antico?');
    expect(rows[5].querySelector('.question-details')?.textContent).toContain('SI: Sì');
    expect(rows[5].querySelector('.question-details')?.textContent).toContain('NO: No');
    expect(rows[6].querySelector('.question-details')?.textContent).toContain('Enigma: Trova la chiave');
    expect(rows[6].querySelector('.question-details')?.textContent).toContain('Soluzione: Nel cassetto');
    expect(rows[6].querySelector('.question-details')?.textContent).toContain('Esito: Una moneta');
    expect(rows[7].textContent).toContain('Lanterna');
    expect(rows[7].querySelector('.question-row, .question-details')).toBeNull();
    expect(root.querySelectorAll('tbody')[1].querySelectorAll('.option-row').length).toBe(0);
  });

});

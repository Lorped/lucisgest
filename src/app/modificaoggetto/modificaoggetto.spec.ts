import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { AuthService } from '../auth.service';
import { Modificaoggetto } from './modificaoggetto';

describe('Modificaoggetto', () => {
  let http: HttpTestingController;

  function setup(role: 'gestore' | 'amministratore', id: string, eventId?: string) {
    TestBed.configureTestingModule({
      imports: [Modificaoggetto],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({ id_evento: eventId }) } },
        },
      ],
    });
    TestBed.inject(AuthService).user.set({ id: 1, userid: role, ruolo: role });
    http = TestBed.inject(HttpTestingController);
    return TestBed.createComponent(Modificaoggetto);
  }

  afterEach(() => http.verify());

  it('carica e salva una modifica al solo nome mantenendo la descrizione', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival', oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
      },
      campi_numerici: [], attributi: [], liste: [], opzioni: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const name = root.querySelector<HTMLInputElement>('#nome')!;
    const description = root.querySelector<HTMLTextAreaElement>('#descrizione')!;
    const submit = root.querySelector<HTMLButtonElement>('[type=submit]')!;
    expect(name.value).toBe('Libro');
    expect(root.textContent).toContain('123456789012');
    expect(submit.disabled).toBe(true);
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectNone('/lucisgest-api/oggetti.php');
    description.value = 'Nuova descrizione';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    description.value = 'Antico';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);
    name.value = '   ';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);
    name.value = '  Nuovo nome  ';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 7, nome: 'Nuovo nome', descrizione: 'Antico',
      domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
    });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=status]')?.textContent).toContain('Oggetto modificato.');
    expect(name.value).toBe('Nuovo nome');
    expect(submit.disabled).toBe(true);
    expect(root.querySelector<HTMLAnchorElement>('.back')?.getAttribute('href')).toBe('/gestioneoggetti');
  });

  it('crea frammenti con MatSelect multiplo e consente di aggiungere, rimuovere e cancellare', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival',
      oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
      },
      campi_numerici: [], attributi: [], liste: [], opzioni: [],
      frammento: null, oggetti_collegabili: [{ id: 8, nome: 'Lanterna' }, { id: 9, nome: 'Chiave' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    let select = await loader
      .getHarness(MatSelectHarness.with({ selector: '#fragment-objects' }));
    const submit = root.querySelector<HTMLButtonElement>('.fragment-form [type=submit]')!;
    const groupName = root.querySelector<HTMLInputElement>('#fragment-name')!;
    expect(await select.isMultiple()).toBe(true);
    expect(submit.disabled).toBe(true);

    const completion = root.querySelector<HTMLTextAreaElement>('#fragment-completion')!;
    completion.value = '  Apri il passaggio  ';
    completion.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);

    await select.clickOptions({ text: 'Lanterna' });
    await select.clickOptions({ text: 'Chiave' });
    await select.close();
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('.fragment-add')!.disabled).toBe(false);
    expect(submit.disabled).toBe(true);
    root.querySelector<HTMLButtonElement>('.fragment-add')!.click();
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);
    expect(root.querySelector('.selected-fragments')?.textContent).toContain('Lanterna');
    expect(root.querySelector('.selected-fragments')?.textContent).toContain('Chiave');
    expect(root.querySelector('.selected-fragments')!.compareDocumentPosition(completion)
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    groupName.value = '  Il tesoro  ';
    groupName.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);

    root.querySelector<HTMLButtonElement>('[aria-label="Rimuovi Lanterna dalla selezione"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.selected-fragments')?.textContent).not.toContain('Lanterna');
    select = await loader.getHarness(MatSelectHarness.with({ selector: '#fragment-objects' }));
    await select.clickOptions({ text: 'Lanterna' });
    await select.close();
    root.querySelector<HTMLButtonElement>('.fragment-add')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.selected-fragments')?.textContent).toContain('Lanterna');

    root.querySelector<HTMLFormElement>('.fragment-form')!.dispatchEvent(new Event('submit'));
    const createRequest = http.expectOne('/lucisgest-api/oggetti.php');
    expect(createRequest.request.body).toMatchObject({
      action: 'create_fragment', id: 7, nomegruppo: 'Il tesoro', completamento: 'Apri il passaggio',
    });
    expect(createRequest.request.body.other_ids).toEqual(expect.arrayContaining([8, 9]));
    createRequest.flush({
      frammento: {
        id: 5, nome: 'Il tesoro', completamento: 'Apri il passaggio',
        membri: [{ id: 7, nome: 'Libro' }, { id: 8, nome: 'Lanterna' }, { id: 9, nome: 'Chiave' }],
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('.fragment-summary')?.textContent).toContain('Altri elementi:');
    expect(root.querySelector('.fragment-summary')?.textContent).toContain('Appartenenza al gruppo: Il tesoro');
    expect(root.querySelector('.fragment-summary')?.textContent).toContain('Lanterna');
    expect(root.querySelector('.fragment-summary')?.textContent).toContain('Completamento: Apri il passaggio');
    expect(root.querySelector('#fragment-objects')).toBeNull();

    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    root.querySelector<HTMLButtonElement>('[aria-label="Cancella il gruppo Il tesoro"]')!.click();
    http.expectNone('/lucisgest-api/oggetti.php');
    root.querySelector<HTMLButtonElement>('[aria-label="Cancella il gruppo Il tesoro"]')!.click();
    expect(confirm).toHaveBeenCalledWith('Eliminare il gruppo "Il tesoro"?');
    const deleteRequest = http.expectOne('/lucisgest-api/oggetti.php');
    expect(deleteRequest.request.body).toEqual({ action: 'delete_fragment', id: 7 });
    deleteRequest.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('.fragment-summary')).toBeNull();
    expect(root.querySelector('#fragment-objects')).not.toBeNull();
    vi.restoreAllMocks();
  });

  it('invia l’evento amministrativo e conserva i dati in caso di errore', async () => {
    const fixture = setup('amministratore', '7', '4');
    http.expectOne('/lucisgest-api/oggetti.php?id=7&id_evento=4').flush({
      evento: 'Festival', oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
      },
      campi_numerici: [], attributi: [], liste: [], opzioni: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const description = root.querySelector<HTMLTextAreaElement>('#descrizione')!;
    description.value = 'Nuova descrizione';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 7, id_evento: 4, nome: 'Libro', descrizione: 'Nuova descrizione',
      domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
    });
    request.flush({ error: 'Oggetto non trovato' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Oggetto non trovato');
    expect(description.value).toBe('Nuova descrizione');
    expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(false);
    expect(root.querySelector<HTMLAnchorElement>('.back')?.getAttribute('href')).toBe('/gestioneoggetti?id_evento=4');
  });

  it('rifiuta identificativi non validi senza effettuare richieste', async () => {
    const fixture = setup('amministratore', '7', '0');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('non valido');
    http.expectNone(() => true);
  });

  it('rifiuta un identificativo evento oltre il limite INT', async () => {
    const fixture = setup('amministratore', '7', '2147483648');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('non valido');
    http.expectNone(() => true);
  });

  it('accetta il valore massimo INT per l’evento', async () => {
    const fixture = setup('amministratore', '7', '2147483647');
    http.expectOne('/lucisgest-api/oggetti.php?id=7&id_evento=2147483647').flush(
      { error: 'Oggetto non trovato' }, { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('Oggetto non trovato');
  });

  it('mostra un errore se l’oggetto non è disponibile', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush(
      { error: 'Oggetto non trovato' }, { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Oggetto non trovato');
    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector<HTMLAnchorElement>('.back')?.getAttribute('href')).toBe('/gestioneoggetti');
  });

  it('salva domanda, risposte, enigma, soluzione e premio e permette di cancellarli', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival',
      oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: 'È antico?', r1: 'Sì', r2: 'No', enigma: 'Trova la chiave', soluzione: 'Nel cassetto', premio: 'Una moneta',
      },
      campi_numerici: [], attributi: [], liste: [],
      opzioni: [{ id: 9, id_campo: 5, campo: 'Condizione', tipo: 'N', valore: 3, testo: 'Apri la porta' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const summary = root.querySelector<HTMLTableRowElement>('.question-summary')!;
    const options = root.querySelector<HTMLElement>('.table-container')!;
    expect(root.querySelector('.question-form')).toBeNull();
    expect(summary.textContent).toContain('È antico?');
    expect(summary.textContent).toContain('SI: Sì');
    expect(summary.textContent).toContain('NO: No');
    expect(summary.cells).toHaveLength(4);
    expect(summary.cells[0].textContent).toContain('Domanda:');
    expect(summary.cells[1].textContent).toContain('SI:');
    expect(summary.cells[2].textContent).toContain('NO:');
    expect(summary.cells[3].querySelector('.clear-question')).not.toBeNull();
    const enigmaSummary = root.querySelector<HTMLTableRowElement>('.enigma-summary')!;
    expect(enigmaSummary.textContent).toContain('Trova la chiave');
    expect(enigmaSummary.textContent).toContain('Nel cassetto');
    expect(enigmaSummary.textContent).toContain('Una moneta');
    expect(options.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    root.querySelector<HTMLButtonElement>('.clear-question')!.click();
    let request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 7, nome: 'Libro', descrizione: 'Antico',
      domanda: null, r1: null, r2: null,
      enigma: 'Trova la chiave', soluzione: 'Nel cassetto', premio: 'Una moneta',
    });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('.question-summary')).toBeNull();
    const questionForm = root.querySelector<HTMLFormElement>('.question-form')!;
    const domanda = root.querySelector<HTMLInputElement>('#domanda')!;
    const r1 = root.querySelector<HTMLInputElement>('#r1')!;
    const r2 = root.querySelector<HTMLInputElement>('#r2')!;
    const submit = questionForm.querySelector<HTMLButtonElement>('[type=submit]')!;
    expect([domanda.value, r1.value, r2.value]).toEqual(['', '', '']);
    expect(root.querySelector('[role=status]')?.textContent).toContain('Domanda eliminata.');

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    root.querySelector<HTMLButtonElement>('.enigma-summary button')!.click();
    request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 7, nome: 'Libro', descrizione: 'Antico',
      domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
    });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('.enigma-summary')).toBeNull();
    expect(root.querySelector('.enigma-form')).not.toBeNull();

    domanda.value = 'Ha valore storico?';
    domanda.dispatchEvent(new Event('input'));
    r1.value = 'Sì';
    r1.dispatchEvent(new Event('input'));
    r2.value = 'No';
    r2.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    questionForm.dispatchEvent(new Event('submit'));
    request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 7, nome: 'Libro', descrizione: 'Antico',
      domanda: 'Ha valore storico?', r1: 'Sì', r2: 'No', enigma: null, soluzione: null, premio: null,
    });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('.question-form')).toBeNull();
    expect(root.querySelector('.question-summary')?.textContent).toContain('Ha valore storico?');
    vi.restoreAllMocks();
  });

  it('salva enigma, soluzione e premio dopo le domande e nasconde il modulo', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival',
      oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: 'È antico?', r1: 'Sì', r2: 'No', enigma: null, soluzione: null, premio: null,
      },
      campi_numerici: [], attributi: [], liste: [], opzioni: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.question-form')).toBeNull();
    const form = root.querySelector<HTMLFormElement>('.enigma-form')!;
    for (const [id, value] of [['enigma', 'Trova la chiave'], ['soluzione', '  Nel cassetto  '], ['premio', 'Una moneta']]) {
      const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 7, nome: 'Libro', descrizione: 'Antico',
      domanda: 'È antico?', r1: 'Sì', r2: 'No',
      enigma: 'Trova la chiave', soluzione: 'Nel cassetto', premio: 'Una moneta',
    });
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('.enigma-form')).toBeNull();
    expect(root.querySelector('.enigma-summary')?.textContent).toContain('Trova la chiave');
    expect(root.querySelector('.enigma-summary')?.textContent).toContain('Soluzione: Nel cassetto');
  });

  it('mostra l’enigma quando l’oggetto non ha domande né opzioni', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival',
      oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, enigma: 'Trova la chiave', soluzione: 'Nel cassetto', premio: 'Una moneta',
      },
      campi_numerici: [], attributi: [], liste: [], opzioni: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.question-summary')).toBeNull();
    expect(root.querySelector('.enigma-summary')?.textContent).toContain('Trova la chiave');
    expect(root.querySelector('.enigma-form')).toBeNull();
  });

  it('elenca le opzioni e valida i limiti del campo selezionato prima di aggiungerne una', async () => {
    const fixture = setup('amministratore', '7', '4');
    http.expectOne('/lucisgest-api/oggetti.php?id=7&id_evento=4').flush({
      evento: 'Festival',
      oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
      },
      campi_numerici: [
        { id: 5, nome: 'Forza', tipo: 'N', minimo: 2, massimo: 6 },
        { id: 6, nome: 'Livello', tipo: 'N', minimo: 0, massimo: 2 },
      ],
      attributi: [], liste: [],
      opzioni: [{ id: 9, id_campo: 5, campo: 'Forza', tipo: 'N', valore: 3, testo: 'Apri la porta' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('tbody')?.textContent).toContain('Forza');
    expect(root.querySelector('tbody')?.textContent).toContain('3');
    expect(root.querySelector('tbody')?.textContent).toContain('Apri la porta');
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Forza' });
    const optionForm = root.querySelector<HTMLFormElement>('.option-form')!;
    const value = optionForm.querySelector<HTMLInputElement>('input[type=number]')!;
    const text = optionForm.querySelector<HTMLInputElement>('input[formControlName=testo]')!;
    const add = optionForm.querySelector<HTMLButtonElement>('[type=submit]')!;
    text.value = '  Nuovo effetto  ';
    text.dispatchEvent(new Event('input'));
    for (const invalid of ['1', '7', '3.5']) {
      value.value = invalid;
      value.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(add.disabled).toBe(true);
    }
    value.value = '6';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(add.disabled).toBe(false);
    await select.clickOptions({ text: 'Livello' });
    fixture.detectChanges();
    expect(add.disabled).toBe(true);
    value.value = '0';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(add.disabled).toBe(false);
    optionForm.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    fixture.detectChanges();
    expect(value.matches(':disabled')).toBe(true);
    expect(root.querySelector('mat-select')?.getAttribute('aria-disabled')).toBe('true');
    expect(request.request.body).toEqual({
      action: 'add_option', id: 7, id_evento: 4, id_campo: 6, valore: 0, testo: 'Nuovo effetto',
    });
    request.flush({ opzione: { id: 10, id_campo: 6, campo: 'Livello', tipo: 'N', valore: 0, testo: 'Nuovo effetto' } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('Nuovo effetto');
    expect(add.disabled).toBe(true);

  });

  it('aggiunge un’opzione per un campo numerico opzionale nel blocco dopo le liste', async () => {
    const fixture = setup('amministratore', '7', '4');
    http.expectOne('/lucisgest-api/oggetti.php?id=7&id_evento=4').flush({
      evento: 'Festival',
      oggetto: {
        id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012',
        domanda: null, r1: null, r2: null, enigma: null, soluzione: null, premio: null,
      },
      campi_numerici: [{ id: 8, nome: 'Bonus', tipo: 'O', minimo: 0, massimo: 4 }],
      attributi: [], liste: [], opzioni: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const headings = Array.from(root.querySelectorAll('h3'), (heading) => heading.textContent?.trim());
    expect(headings.indexOf('Nuova opzione numerico opzionale'))
      .toBeGreaterThan(headings.indexOf('Nuova opzione lista'));
    expect(root.querySelector('.option-form')).toBeNull();
    const optionalForm = root.querySelector<HTMLFormElement>('.optional-numeric-form')!;
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Bonus' });
    const value = optionalForm.querySelector<HTMLInputElement>('input[formControlName=valore]')!;
    const text = optionalForm.querySelector<HTMLInputElement>('input[formControlName=testo]')!;
    const add = optionalForm.querySelector<HTMLButtonElement>('[type=submit]')!;
    text.value = 'Bonus presente';
    text.dispatchEvent(new Event('input'));
    value.value = '5';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(add.disabled).toBe(true);
    value.value = '0';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(add.disabled).toBe(false);
    optionalForm.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'add_option', id: 7, id_evento: 4, id_campo: 8, valore: 0, testo: 'Bonus presente',
    });
    request.flush({
      opzione: { id: 11, id_campo: 8, campo: 'Bonus', tipo: 'O', valore: 0, testo: 'Bonus presente' },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('Bonus presente');
  });

  it('elimina l’opzione solo dopo conferma e mantiene gli altri dati in caso di errore', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival',
      oggetto: { id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012' },
      campi_numerici: [{ id: 5, nome: 'Forza', tipo: 'N', minimo: 0, massimo: 6 }],
      attributi: [], liste: [],
      opzioni: [{ id: 9, id_campo: 5, campo: 'Forza', tipo: 'N', valore: 3, testo: 'Apri la porta' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const name = root.querySelector<HTMLInputElement>('#nome')!;
    name.value = 'Modifica non salvata';
    name.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const button = root.querySelector<HTMLButtonElement>('tbody button')!;
    button.click();
    http.expectNone('/lucisgest-api/oggetti.php');
    button.click();
    let request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({ action: 'delete_option', id: 7, id_opzione: 9 });
    request.flush({ error: 'Errore eliminazione' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Errore eliminazione');
    expect(root.querySelector('tbody')?.textContent).toContain('Apri la porta');
    button.click();
    request = http.expectOne('/lucisgest-api/oggetti.php');
    request.flush({ ok: true });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Nessuna opzione definita.');
    expect(name.value).toBe('Modifica non salvata');
    expect(confirm).toHaveBeenCalledTimes(3);
    vi.restoreAllMocks();
  });

  it('aggiunge un attributo sì/no con il solo testo e mostra sì nell’elenco', async () => {
    const fixture = setup('amministratore', '7', '4');
    http.expectOne('/lucisgest-api/oggetti.php?id=7&id_evento=4').flush({
      evento: 'Festival',
      oggetto: { id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012' },
      campi_numerici: [],
      attributi: [{ id: 8, nome: 'Coraggioso' }], liste: [],
      opzioni: [{ id: 9, id_campo: 8, campo: 'Coraggioso', tipo: 'A', valore: 1, testo: 'Già presente' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('tbody')?.textContent).toContain('Sì');
    expect(root.textContent).toContain('Non sono disponibili campi numerici');
    const form = root.querySelector<HTMLFormElement>('.attribute-form')!;
    const text = form.querySelector<HTMLInputElement>('input')!;
    const add = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    expect(form.querySelector('input[type=number]')).toBeNull();
    expect(add.disabled).toBe(true);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Coraggioso' });
    text.value = '   ';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(add.disabled).toBe(true);
    text.value = '  Testo attributo  ';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(add.disabled).toBe(false);
    form.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'add_option', id: 7, id_evento: 4, id_campo: 8, testo: 'Testo attributo',
    });
    fixture.detectChanges();
    expect(text.matches(':disabled')).toBe(true);
    request.flush({ opzione: { id: 10, id_campo: 8, campo: 'Coraggioso', tipo: 'A', valore: 1, testo: 'Testo attributo' } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('Testo attributo');
    expect(add.disabled).toBe(true);
  });

  it('conserva i dati inseriti per l’attributo quando il salvataggio fallisce', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival', oggetto: { id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012' },
      campi_numerici: [], attributi: [{ id: 8, nome: 'Coraggioso' }], liste: [], opzioni: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Coraggioso' });
    const form = root.querySelector<HTMLFormElement>('.attribute-form')!;
    const text = form.querySelector<HTMLInputElement>('input')!;
    text.value = 'Testo da conservare';
    text.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    http.expectOne('/lucisgest-api/oggetti.php').flush(
      { error: 'Campo non trovato per questo evento' }, { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Campo non trovato');
    expect(text.value).toBe('Testo da conservare');
    expect(form.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(false);
  });

  it('mantiene la riga numerica durante l’inserimento di un attributo', async () => {
    const fixture = setup('gestore', '7');
    http.expectOne('/lucisgest-api/oggetti.php?id=7').flush({
      evento: 'Festival', oggetto: { id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012' },
      campi_numerici: [{ id: 5, nome: 'Forza', tipo: 'N', minimo: 0, massimo: 6 }],
      attributi: [{ id: 8, nome: 'Coraggioso' }], liste: [], opzioni: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const selects = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness);
    await selects[0].clickOptions({ text: 'Forza' });
    const numericForm = root.querySelector<HTMLFormElement>('.option-form')!;
    const value = numericForm.querySelector<HTMLInputElement>('input[type=number]')!;
    value.value = '3';
    value.dispatchEvent(new Event('input'));
    const numericText = numericForm.querySelector<HTMLInputElement>('input[formControlName=testo]')!;
    numericText.value = 'Bozza numerica';
    numericText.dispatchEvent(new Event('input'));
    await selects[1].clickOptions({ text: 'Coraggioso' });
    const attributeForm = root.querySelector<HTMLFormElement>('.attribute-form')!;
    const text = attributeForm.querySelector<HTMLInputElement>('input')!;
    text.value = 'Testo attributo';
    text.dispatchEvent(new Event('input'));
    attributeForm.dispatchEvent(new Event('submit'));
    http.expectOne('/lucisgest-api/oggetti.php').flush({
      opzione: { id: 10, id_campo: 8, campo: 'Coraggioso', tipo: 'A', valore: 1, testo: 'Testo attributo' },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(await selects[0].getValueText()).toBe('Forza');
    expect(value.value).toBe('3');
    expect(numericText.value).toBe('Bozza numerica');
    expect(numericForm.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(false);
  });

  it('aggiunge un valore della lista selezionata e mostra la sua etichetta', async () => {
    const fixture = setup('amministratore', '7', '4');
    http.expectOne('/lucisgest-api/oggetti.php?id=7&id_evento=4').flush({
      evento: 'Festival', oggetto: { id: 7, nome: 'Libro', descrizione: 'Antico', barcode: '123456789012' },
      campi_numerici: [], attributi: [],
      liste: [
        { id: 10, nome: 'Colore', valori: [{ id: 1, etichetta: 'Rosso' }, { id: 4294967295, etichetta: 'Blu' }] },
        { id: 11, nome: 'Materiale', valori: [{ id: 1, etichetta: 'Ferro' }] },
      ],
      opzioni: [{ id: 9, id_campo: 10, campo: 'Colore', tipo: 'L', valore: 1, valore_etichetta: 'Rosso', testo: 'Porta' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('tbody')?.textContent).toContain('Rosso');
    const form = root.querySelector<HTMLFormElement>('.list-form')!;
    const selects = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness);
    expect(await selects[1].isDisabled()).toBe(true);
    await selects[0].clickOptions({ text: 'Colore' });
    await selects[1].clickOptions({ text: 'Rosso' });
    const text = form.querySelector<HTMLInputElement>('input')!;
    text.value = '  Testo della lista  ';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const add = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    expect(add.disabled).toBe(false);
    await selects[0].clickOptions({ text: 'Materiale' });
    fixture.detectChanges();
    expect(await selects[1].getValueText()).toBe('');
    expect(add.disabled).toBe(true);
    await selects[0].clickOptions({ text: 'Colore' });
    await selects[1].clickOptions({ text: 'Blu' });
    form.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/oggetti.php');
    expect(request.request.body).toEqual({
      action: 'add_option', id: 7, id_evento: 4, id_campo: 10, valore: 4294967295, testo: 'Testo della lista',
    });
    request.flush({ opzione: {
      id: 10, id_campo: 10, campo: 'Colore', tipo: 'L', valore: 4294967295,
      valore_etichetta: 'Blu', testo: 'Testo della lista',
    } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('Blu');
    expect(root.querySelector('tbody')?.textContent).not.toContain('4294967295');
    expect(add.disabled).toBe(true);
  });
});

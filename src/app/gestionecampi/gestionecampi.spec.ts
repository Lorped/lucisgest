import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth.service';
import { Gestionecampi } from './gestionecampi';

describe('Gestionecampi', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Gestionecampi],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function setup(bloccato = false, campi: unknown[] = []) {
    const fixture = TestBed.createComponent(Gestionecampi);
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato, campi });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function setValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
    element.value = value;
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input'));
  }

  it('accetta zero e richiede limiti interi in ordine strettamente crescente', async () => {
    const fixture = await setup();
    const root: HTMLElement = fixture.nativeElement;
    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Punti');
    const minimo = root.querySelector<HTMLInputElement>('#minimo')!;
    const massimo = root.querySelector<HTMLInputElement>('#massimo')!;
    setValue(minimo, '1');
    for (const invalid of ['', '0', '1', '-1', '1.5', '1,5', '2e1', '2147483648']) {
      setValue(massimo, invalid);
      fixture.detectChanges();
      expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled, invalid).toBe(true);
    }
    setValue(massimo, '1');
    for (const invalid of ['', '1', '-1', '1.5', '2147483648', '2']) {
      setValue(minimo, invalid);
      fixture.detectChanges();
      expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled, invalid).toBe(true);
    }
    setValue(minimo, '0');
    setValue(massimo, '0');
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true);
    setValue(massimo, '1');
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(false);
    setValue(massimo, '2147483647');
    fixture.detectChanges();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({
      nome: 'Punti', tipo: 'N', minimo: '0', massimo: '2147483647', opzioni: [],
    });
    request.flush({ id: 1 });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato: false, campi: [
      { id: 1, nome: 'Punti', tipo: 'N', minimo: 0, massimo: 2147483647, opzioni: [] },
    ] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Campo creato.');
    expect(root.textContent).toContain('Numerico: da 0 a 2147483647');
  });

  it('crea un campo numerico opzionale con minimo zero e massimo obbligatorio', async () => {
    const fixture = await setup();
    const root: HTMLElement = fixture.nativeElement;
    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Bonus');
    setValue(root.querySelector<HTMLSelectElement>('#tipo')!, 'O');
    fixture.detectChanges();
    expect(root.textContent).toContain('Valore minimo: 0');
    const massimo = root.querySelector<HTMLInputElement>('#massimo')!;
    for (const invalid of ['', '0', '-1', '1.5', '2147483648']) {
      setValue(massimo, invalid);
      fixture.detectChanges();
      expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled, invalid).toBe(true);
    }
    setValue(massimo, '20');
    fixture.detectChanges();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    let request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ nome: 'Bonus', tipo: 'O', minimo: '0', massimo: '20', opzioni: [] });
    request.flush({ id: 2 });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato: false, campi: [
      { id: 2, nome: 'Bonus', tipo: 'O', minimo: 0, massimo: 20, opzioni: [] },
    ] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Numerico opzionale: da 0 a 20');
    root.querySelector<HTMLButtonElement>('#edit-2')!.click();
    fixture.detectChanges();
    expect(root.querySelector('#edit-minimo-2')).toBeNull();
    const editMaximum = root.querySelector<HTMLInputElement>('#edit-massimo-2')!;
    setValue(editMaximum, '25');
    root.querySelector<HTMLFormElement>('form[aria-label="Modifica Bonus"]')!.dispatchEvent(new Event('submit'));
    request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 2, nome: 'Bonus', minimo: '0', massimo: '25', conferma: null,
    });
    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato: false, campi: [
      { id: 2, nome: 'Bonus', tipo: 'O', minimo: 0, massimo: 25, opzioni: [] },
    ] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Numerico opzionale: da 0 a 25');
  });

  it('richiede valori non vuoti per le liste e invia le opzioni insieme al campo', async () => {
    const fixture = await setup();
    const root: HTMLElement = fixture.nativeElement;
    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Colore');
    setValue(root.querySelector<HTMLSelectElement>('#tipo')!, 'L');
    fixture.detectChanges();
    const options = root.querySelector<HTMLTextAreaElement>('#opzioni')!;
    setValue(options, 'Rosso\n\nBlu');
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true);
    setValue(options, ' Rosso \nBlu');
    fixture.detectChanges();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ nome: 'Colore', tipo: 'L', minimo: null, massimo: null, opzioni: ['Rosso', 'Blu'] });
    request.flush({ error: 'Nome del campo o valore della lista già utilizzato' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('già utilizzato');
    expect(options.value).toBe(' Rosso \nBlu');
  });

  it('crea un attributo senza limiti né opzioni', async () => {
    const fixture = await setup();
    const root: HTMLElement = fixture.nativeElement;
    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Ferito');
    setValue(root.querySelector<HTMLSelectElement>('#tipo')!, 'A');
    fixture.detectChanges();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ nome: 'Ferito', tipo: 'A', minimo: null, massimo: null, opzioni: [] });
    request.flush({ id: 1 });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato: false, campi: [] });
    await fixture.whenStable();
  });

  it('non permette la creazione se la configurazione è bloccata', async () => {
    const fixture = await setup(true);
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('configurazione dei campi è bloccata');
    expect(root.querySelector('form')).toBeNull();
  });

  it('richiede conferma per i limiti e la richiede nuovamente se cambiano le schede coinvolte', async () => {
    const campo = { id: 7, nome: 'Punti', tipo: 'N', minimo: 0, massimo: 10, opzioni: [] };
    const fixture = await setup(false, [campo]);
    const root: HTMLElement = fixture.nativeElement;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    root.querySelector<HTMLButtonElement>('#edit-7')!.click();
    fixture.detectChanges();
    const form = root.querySelector<HTMLFormElement>('form[aria-label="Modifica Punti"]')!;
    const minimum = root.querySelector<HTMLInputElement>('#edit-minimo-7')!;
    const maximum = root.querySelector<HTMLInputElement>('#edit-massimo-7')!;
    setValue(minimum, '5');
    setValue(maximum, '5');
    fixture.detectChanges();
    expect(form.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true);
    setValue(maximum, '8');
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    let request = http.expectOne('/lucisgest-api/campi.php');
    const body = { action: 'update', id: 7, nome: 'Punti', minimo: '5', massimo: '8' };
    expect(request.request.body).toEqual({ ...body, conferma: null });
    const preview = { minimo: 0, massimo: 10, nuovo_minimo: 5, nuovo_massimo: 8, schede: 2, fuori: 1 };
    request.flush({ code: 'CONFERMA_LIMITI', conferma: preview }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Valori fuori dai nuovi limiti: 1'));
    http.expectNone('/lucisgest-api/campi.php');
    expect(root.querySelector('form[aria-label="Modifica Punti"]')).not.toBeNull();

    form.dispatchEvent(new Event('submit'));
    request = http.expectOne('/lucisgest-api/campi.php');
    request.flush({ code: 'CONFERMA_LIMITI', conferma: preview }, { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ ...body, conferma: preview });
    const changed = { ...preview, schede: 3, fuori: 2 };
    request.flush({ code: 'CONFERMA_LIMITI', conferma: changed }, { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ ...body, conferma: changed });
    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({
      evento: 'Festival', bloccato: false, campi: [{ ...campo, minimo: 5, massimo: 8 }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(confirm).toHaveBeenCalledTimes(3);
    expect(root.textContent).toContain('Campo modificato.');
    expect(root.textContent).toContain('Numerico: da 5 a 8');
    confirm.mockRestore();
  });

  it('modifica il nome di una lista senza modificare le opzioni', async () => {
    const campo = { id: 8, nome: 'Colore', tipo: 'L', minimo: null, massimo: null, opzioni: ['Rosso', 'Blu'],
      dettaglio_opzioni: [{ id: 1, etichetta: 'Rosso', utilizzi: 2 }, { id: 2, etichetta: 'Blu', utilizzi: 0 }] };
    const fixture = await setup(false, [campo]);
    const root: HTMLElement = fixture.nativeElement;
    const confirm = vi.spyOn(window, 'confirm');
    root.querySelector<HTMLButtonElement>('#edit-8')!.click();
    fixture.detectChanges();
    setValue(root.querySelector<HTMLInputElement>('#edit-nome-8')!, 'Tinta');
    root.querySelector<HTMLFormElement>('form[aria-label="Modifica Colore"]')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({
      action: 'update', id: 8, nome: 'Tinta', minimo: null, massimo: null, conferma: null, conferma_opzioni: null,
      opzioni: [{ id: 1, etichetta: 'Rosso' }, { id: 2, etichetta: 'Blu' }],
      opzioni_originali: [{ id: 1, etichetta: 'Rosso' }, { id: 2, etichetta: 'Blu' }],
    });

    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato: false, campi: [{ ...campo, nome: 'Tinta' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Lista: Rosso, Blu');
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('impedisce di rimuovere un valore della lista usato nelle opzioni degli oggetti', async () => {
    const campo = { id: 8, nome: 'Colore', tipo: 'L', minimo: null, massimo: null, opzioni: ['Rosso', 'Blu'],
      dettaglio_opzioni: [
        { id: 1, etichetta: 'Rosso', utilizzi: 0, utilizzi_oggetti: 2 },
        { id: 2, etichetta: 'Blu', utilizzi: 0, utilizzi_oggetti: 0 },
      ] };
    const fixture = await setup(false, [campo]);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('#edit-8')!.click();
    fixture.detectChanges();
    const button = root.querySelector<HTMLButtonElement>('[aria-label="Rimuovi valore 1"]')!;
    expect(button.disabled).toBe(true);
    expect(root.textContent).toContain('Opzioni degli oggetti che utilizzano questo valore: 2');
  });

  it('modifica la lista, impedisce la rimozione dei valori usati e conferma la loro rinomina', async () => {
    const campo = { id: 8, nome: 'Colore', tipo: 'L', minimo: null, massimo: null, opzioni: ['Rosso', 'Blu'],
      dettaglio_opzioni: [{ id: 1, etichetta: 'Rosso', utilizzi: 2 }, { id: 2, etichetta: 'Blu', utilizzi: 0 }] };
    const fixture = await setup(false, [campo]);
    const root: HTMLElement = fixture.nativeElement;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    root.querySelector<HTMLButtonElement>('#edit-8')!.click();
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('[aria-label="Rimuovi valore 1"]')!.disabled).toBe(true);
    root.querySelector<HTMLButtonElement>('[aria-label="Rimuovi valore 2"]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('#add-option-8')!.click();
    fixture.detectChanges();
    const form = root.querySelector<HTMLFormElement>('form[aria-label="Modifica Colore"]')!;
    expect(form.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true);
    setValue(root.querySelector<HTMLInputElement>('#edit-option-8-0')!, 'Bordeaux');
    setValue(root.querySelector<HTMLInputElement>('#edit-option-8-1')!, 'Verde');
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    let request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body.opzioni).toEqual([{ id: 1, etichetta: 'Bordeaux' }, { id: null, etichetta: 'Verde' }]);
    expect(request.request.body.opzioni_originali).toEqual([{ id: 1, etichetta: 'Rosso' }, { id: 2, etichetta: 'Blu' }]);
    request.flush({ code: 'CONFERMA_OPZIONI', conferma_opzioni: 'token', schede: 2 },
      { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Schede con valori rinominati: 2'));
    http.expectNone('/lucisgest-api/campi.php');
    expect(root.querySelector<HTMLInputElement>('#edit-option-8-0')!.value).toBe('Bordeaux');

    form.dispatchEvent(new Event('submit'));
    request = http.expectOne('/lucisgest-api/campi.php');
    request.flush({ code: 'CONFERMA_OPZIONI', conferma_opzioni: 'token', schede: 2 },
      { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body.conferma_opzioni).toBe('token');
    request.flush({ code: 'CONFERMA_OPZIONI', conferma_opzioni: 'token-aggiornato', schede: 3 },
      { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body.conferma_opzioni).toBe('token-aggiornato');
    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato: false, campi: [{
      ...campo, opzioni: ['Bordeaux', 'Verde'],
      dettaglio_opzioni: [{ id: 1, etichetta: 'Bordeaux', utilizzi: 2 }, { id: 3, etichetta: 'Verde', utilizzi: 0 }],
    }] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Lista: Bordeaux, Verde');
    expect(confirm).toHaveBeenCalledTimes(3);
    confirm.mockRestore();
  });

  it('richiede almeno un valore nella lista modificata', async () => {
    const campo = { id: 8, nome: 'Colore', tipo: 'L', minimo: null, massimo: null, opzioni: ['Blu'],
      dettaglio_opzioni: [{ id: 1, etichetta: 'Blu', utilizzi: 0 }] };
    const fixture = await setup(false, [campo]);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('#edit-8')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[aria-label="Rimuovi valore 1"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('form[aria-label="Modifica Colore"] [type=submit]')!.disabled).toBe(true);
  });

  it('consente di eliminare un campo bloccato solo dopo conferma', async () => {
    const campo = { id: 9, nome: 'Ferito', tipo: 'A', minimo: null, massimo: null, opzioni: [] };
    const fixture = await setup(true, [campo]);
    const root: HTMLElement = fixture.nativeElement;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(root.querySelector<HTMLButtonElement>('#edit-9')).not.toBeNull();
    const remove = root.querySelector<HTMLButtonElement>('[aria-label="Elimina Ferito"]')!;
    remove.click();
    http.expectNone('/lucisgest-api/campi.php');
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('valori in tutte le schede'));
    remove.click();
    const request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ action: 'delete', id: 9 });
    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php').flush({ evento: 'Festival', bloccato: true, campi: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Campo eliminato.');
    expect(root.textContent).toContain('Nessun campo definito.');
    confirm.mockRestore();
  });

  it('richiede una scelta esplicita e blocca il cambio evento durante un inserimento non salvato', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
    const fixture = TestBed.createComponent(Gestionecampi);
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 1, nome: 'Primo' }, { id: 2, nome: 'Secondo' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const select = root.querySelector<HTMLSelectElement>('#selected-event')!;
    expect(select.value).toBe('');
    expect(root.querySelector('#create-title')).toBeNull();
    http.expectNone('/lucisgest-api/campi.php');

    setValue(select, '1');
    let request = http.expectOne('/lucisgest-api/campi.php?id_evento=1');
    expect(request.request.method).toBe('GET');
    request.flush({ evento: 'Primo', bloccato: false, campi: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    const name = root.querySelector<HTMLInputElement>('#nome')!;
    setValue(name, 'Bozza');
    fixture.detectChanges();
    expect(select.disabled).toBe(true);
    expect(root.textContent).toContain('Salva o annulla tutte le modifiche');
    setValue(select, '2');
    expect(select.value).toBe('1');
    http.expectNone('/lucisgest-api/campi.php?id_evento=2');

    setValue(name, '');
    fixture.detectChanges();
    expect(select.disabled).toBe(false);
    setValue(name, 'Altra bozza');
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[type=button]')!.click();
    fixture.detectChanges();
    expect(name.value).toBe('');
    expect(select.disabled).toBe(false);
    setValue(select, '2');
    request = http.expectOne('/lucisgest-api/campi.php?id_evento=2');
    request.flush({ evento: 'Secondo', bloccato: false, campi: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Evento: Secondo');

    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Nuovo');
    setValue(root.querySelector<HTMLSelectElement>('#tipo')!, 'A');
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ id_evento: 2, nome: 'Nuovo', tipo: 'A', minimo: null, massimo: null, opzioni: [] });
    expect(select.disabled).toBe(true);
    request.flush({ id: 3 });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php?id_evento=2').flush({ evento: 'Secondo', bloccato: false, campi: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(select.disabled).toBe(false);
  });

  it('blocca il cambio evento per modifiche a campi e opzioni, e lo consente dopo annullamento', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
    const fixture = TestBed.createComponent(Gestionecampi);
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 1, nome: 'Primo' }, { id: 2, nome: 'Secondo' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const select = root.querySelector<HTMLSelectElement>('#selected-event')!;
    setValue(select, '1');
    const campo = { id: 8, nome: 'Colore', tipo: 'L', minimo: null, massimo: null, opzioni: ['Blu'],
      dettaglio_opzioni: [{ id: 1, etichetta: 'Blu', utilizzi: 0 }] };
    http.expectOne('/lucisgest-api/campi.php?id_evento=1').flush({ evento: 'Primo', bloccato: false, campi: [campo] });
    await fixture.whenStable();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('#edit-8')!.click();
    fixture.detectChanges();
    expect(select.disabled).toBe(false);
    const option = root.querySelector<HTMLInputElement>('#edit-option-8-0')!;
    setValue(option, 'Verde');
    fixture.detectChanges();
    expect(select.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('#edit-8')!.disabled).toBe(true);
    setValue(option, 'Blu');
    fixture.detectChanges();
    expect(select.disabled).toBe(false);
    root.querySelector<HTMLButtonElement>('#add-option-8')!.click();
    fixture.detectChanges();
    expect(select.disabled).toBe(true);
    setValue(root.querySelector<HTMLInputElement>('#nome')!, 'Bozza');
    fixture.detectChanges();
    const form = root.querySelector<HTMLFormElement>('form[aria-label="Modifica Colore"]')!;
    const cancel = Array.from(form.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.trim() === 'Annulla')!;
    cancel.click();
    fixture.detectChanges();
    expect(select.disabled).toBe(true);
    const cancelCreate = Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Annulla inserimento')!;
    cancelCreate.click();
    fixture.detectChanges();
    expect(select.disabled).toBe(false);
    setValue(select, '2');
    http.expectOne('/lucisgest-api/campi.php?id_evento=2').flush({ evento: 'Secondo', bloccato: false, campi: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Evento: Secondo');
  });

  it('associa modifiche ed eliminazioni dell’amministratore all’evento scelto', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
    const fixture = TestBed.createComponent(Gestionecampi);
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 5, nome: 'Festival' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    setValue(root.querySelector<HTMLSelectElement>('#selected-event')!, '5');
    const campo = { id: 9, nome: 'Ferito', tipo: 'A', minimo: null, massimo: null, opzioni: [], dettaglio_opzioni: [] };
    http.expectOne('/lucisgest-api/campi.php?id_evento=5').flush({ evento: 'Festival', bloccato: true, campi: [campo] });
    await fixture.whenStable();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('#edit-9')!.click();
    fixture.detectChanges();
    setValue(root.querySelector<HTMLInputElement>('#edit-nome-9')!, 'Ferita');
    root.querySelector<HTMLFormElement>('form[aria-label="Modifica Ferito"]')!.dispatchEvent(new Event('submit'));
    let request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ action: 'update', id_evento: 5, id: 9, nome: 'Ferita', minimo: null, massimo: null, conferma: null });
    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php?id_evento=5').flush({
      evento: 'Festival', bloccato: true, campi: [{ ...campo, nome: 'Ferita' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    root.querySelector<HTMLButtonElement>('[aria-label="Elimina Ferita"]')!.click();
    request = http.expectOne('/lucisgest-api/campi.php');
    expect(request.request.body).toEqual({ action: 'delete', id_evento: 5, id: 9 });
    request.flush({ ok: true });
    await Promise.resolve();
    http.expectOne('/lucisgest-api/campi.php?id_evento=5').flush({ evento: 'Festival', bloccato: true, campi: [] });
    await fixture.whenStable();
    confirm.mockRestore();
  });

  it('permette di riprovare il caricamento degli eventi senza selezionarne automaticamente uno', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'admin', ruolo: 'amministratore' });
    const fixture = TestBed.createComponent(Gestionecampi);
    http.expectOne('/lucisgest-api/eventi.php').flush({ error: 'Errore' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[role=alert]')?.textContent).toContain('non disponibile');
    root.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Nessun evento disponibile.');
    http.expectNone('/lucisgest-api/campi.php');
  });
});

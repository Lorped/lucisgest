import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CdkDropList } from '@angular/cdk/drag-drop';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth.service';
import { Gestioneutenti } from './gestioneutenti';

describe('Gestioneutenti', () => {
  let http: HttpTestingController;

  function setup(role: 'gestore' | 'amministratore') {
    TestBed.configureTestingModule({
      imports: [Gestioneutenti],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(AuthService).user.set({ id: 1, userid: role, ruolo: role });
    http = TestBed.inject(HttpTestingController);
    return TestBed.createComponent(Gestioneutenti);
  }

  afterEach(() => http.verify());

  it('seleziona le schede, chiede conferma e mantiene la selezione in caso di errore', async () => {
    const fixture = setup('gestore');
    const schede = [
      { id: '18446744073709551615', nome_personaggio: 'Ada', userid: 'ada', nome_giocatore: 'Anna', valori: {} },
      { id: '8', nome_personaggio: 'Bruno', userid: 'bruno', nome_giocatore: 'Paolo', valori: {} },
    ];
    http.expectOne('/lucisgest-api/utenti.php').flush({ evento: 'Festival', campi: [], schede, prossimo_numero: 3 });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const all = await loader.getHarness(MatCheckboxHarness.with({ selector: 'thead mat-checkbox' }));
    const rows = await loader.getAllHarnesses(MatCheckboxHarness.with({ selector: 'tbody mat-checkbox' }));
    const remove = Array.from(root.querySelectorAll('button')).find((button) => button.textContent?.includes('Rimuovi selezionati'))!;
    expect(remove.disabled).toBe(true);
    await rows[0].check();
    expect(await all.isIndeterminate()).toBe(true);
    expect(remove.disabled).toBe(false);
    await all.check();
    expect(await rows[1].isChecked()).toBe(true);
    await all.uncheck();
    expect(await rows[0].isChecked()).toBe(false);
    expect(remove.disabled).toBe(true);
    await all.check();
    await rows[1].uncheck();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    remove.click();
    http.expectNone({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    remove.click();
    let request = http.expectOne({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    expect(request.request.body).toEqual({ action: 'delete', ids: ['18446744073709551615'] });
    request.flush({ error: 'Scheda non disponibile' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Scheda non disponibile');
    expect(await rows[0].isChecked()).toBe(true);
    remove.click();
    request = http.expectOne({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    request.flush({ ok: true });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/utenti.php').flush({ evento: 'Festival', campi: [], schede: [schede[1]], prossimo_numero: 3 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(root.querySelector('tbody')?.textContent).toContain('Bruno');
    expect(remove.disabled).toBe(true);
    confirm.mockRestore();
  });

  it('azzera la selezione cambiando evento e invia l’evento amministrativo', async () => {
    const fixture = setup('amministratore');
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 4, nome: 'Uno' }, { id: 5, nome: 'Due' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const eventSelect = await loader.getHarness(MatSelectHarness.with({ selector: 'section mat-select' }));
    const data = { evento: 'Uno', campi: [], prossimo_numero: 2,
      schede: [{ id: '7', nome_personaggio: 'Ada', userid: 'ada', nome_giocatore: 'Anna', valori: {} }] };
    await eventSelect.clickOptions({ text: 'Uno' });
    http.expectOne('/lucisgest-api/utenti.php?id_evento=4').flush(data);
    await fixture.whenStable();
    const first = await loader.getHarness(MatCheckboxHarness.with({ selector: 'tbody mat-checkbox' }));
    await first.check();
    await eventSelect.clickOptions({ text: 'Due' });
    http.expectOne('/lucisgest-api/utenti.php?id_evento=5').flush({ ...data, evento: 'Due' });
    await fixture.whenStable();
    const second = await loader.getHarness(MatCheckboxHarness.with({ selector: 'tbody mat-checkbox' }));
    expect(await second.isChecked()).toBe(false);
    await second.check();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const root: HTMLElement = fixture.nativeElement;
    Array.from(root.querySelectorAll('button')).find((button) => button.textContent?.includes('Rimuovi selezionati'))!.click();
    const request = http.expectOne({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    expect(request.request.body).toEqual({ action: 'delete', ids: ['7'], id_evento: 5 });
    request.flush({ ok: true });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/utenti.php?id_evento=5').flush({ ...data, evento: 'Due', schede: [] });
    await fixture.whenStable();
    confirm.mockRestore();
  });

  it('mostra le schede del gestore e le colonne selezionate con i valori specifici', async () => {
    const fixture = setup('gestore');
    http.expectOne('/lucisgest-api/utenti.php').flush({
      evento: 'Festival',
      campi: [
        { id: 1, nome: 'Forza', tipo: 'N' },
        { id: 2, nome: 'Clan', tipo: 'L' },
        { id: 3, nome: 'Coraggioso', tipo: 'A' },
        { id: 4, nome: 'Bonus facoltativo', tipo: 'O' },
      ],
      schede: [
        { id: '18446744073709551615', nome_personaggio: 'Ada', userid: 'ada01', nome_giocatore: 'Anna',
          valori: { 1: '0.0000', 2: 'Blu', 3: 'Sì', 4: '0' } },
        { id: '8', nome_personaggio: 'Bruno', userid: 'bruno02', nome_giocatore: 'Paolo', valori: {} },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Festival');
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Forza' });
    await select.clickOptions({ text: 'Clan' });
    await select.clickOptions({ text: 'Coraggioso' });
    await select.clickOptions({ text: 'Bonus facoltativo' });
    await select.close();
    fixture.detectChanges();
    const rows = root.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect(rows).toHaveLength(2);
    expect(Array.from(rows[0].cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['Ada', 'ada01', 'Anna', '0.0000', 'Blu', 'Sì', '0']);
    expect(Array.from(rows[1].cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['Bruno', 'bruno02', 'Paolo', '—', '—', 'No', '—']);
    await select.clickOptions({ text: 'Clan' });
    await select.close();
    fixture.detectChanges();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['Ada', 'ada01', 'Anna', '0.0000', 'Sì', '0']);
  });

  it('riordina le colonne dal titolo mantenendo i valori e la selezione', async () => {
    const fixture = setup('gestore');
    http.expectOne('/lucisgest-api/utenti.php').flush({
      evento: 'Festival', campi: [{ id: 1, nome: 'Forza', tipo: 'N' }],
      schede: [
        { id: '7', nome_personaggio: 'Ada', userid: 'ada01', nome_giocatore: 'Anna', valori: { 1: '3' } },
        { id: '8', nome_personaggio: 'Bruno', userid: 'bruno02', nome_giocatore: 'Paolo', valori: { 1: '0' } },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const rowCheckbox = await loader.getHarness(MatCheckboxHarness.with({ selector: 'tbody tr:first-child mat-checkbox' }));
    await rowCheckbox.check();
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Forza' });
    await select.close();
    fixture.detectChanges();
    expect(root.querySelectorAll('thead th button')).toHaveLength(4);
    expect(root.querySelector<HTMLButtonElement>('thead th[data-column-id="campo-1"] button')?.textContent?.trim())
      .toBe('Forza');
    expect(root.querySelector('thead button[aria-label^="Sposta "]')).toBeNull();

    const forza = root.querySelector<HTMLButtonElement>('[aria-label="Riordina Forza"]')!;
    forza.focus();
    forza.click();
    fixture.detectChanges();
    expect(forza.getAttribute('aria-pressed')).toBe('true');
    forza.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    const rows = root.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect(Array.from(rows[0].cells, (cell) => cell.textContent?.trim()).slice(1)).toEqual(['Ada', 'ada01', '3', 'Anna']);
    expect(Array.from(rows[1].cells, (cell) => cell.textContent?.trim()).slice(1)).toEqual(['Bruno', 'bruno02', '0', 'Paolo']);
    expect(rows[0].cells[0].querySelector('mat-checkbox')).not.toBeNull();
    expect(await rowCheckbox.isChecked()).toBe(true);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Riordina Forza');
    expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('[role=status]')?.textContent).toContain('Forza spostata in posizione 3 di 4');

    const userid = root.querySelector<HTMLButtonElement>('[aria-label="Riordina Userid"]')!;
    userid.focus();
    userid.click();
    userid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['ada01', 'Ada', '3', 'Anna']);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Riordina Userid');
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement?.getAttribute('aria-pressed')).toBe('false');

    await select.clickOptions({ text: 'Forza' });
    await select.close();
    fixture.detectChanges();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['ada01', 'Ada', 'Anna']);
    await select.clickOptions({ text: 'Forza' });
    await select.close();
    fixture.detectChanges();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['ada01', 'Ada', 'Anna', '3']);

    const list = fixture.debugElement.query(By.directive(CdkDropList)).injector.get(CdkDropList);
    const items = list.getSortedItems();
    expect(items.map((item) => item.data)).toEqual(['userid', 'personaggio', 'giocatore', 'campo-1']);
    const drop = {
      previousIndex: 3, currentIndex: 0, item: items[3], container: list, previousContainer: list,
      isPointerOverContainer: false, distance: { x: -100, y: 0 }, dropPoint: { x: 0, y: 0 },
      event: new MouseEvent('mouseup'),
    };
    list.dropped.emit(drop);
    fixture.detectChanges();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['ada01', 'Ada', 'Anna', '3']);
    list.dropped.emit({ ...drop, isPointerOverContainer: true });
    fixture.detectChanges();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['3', 'ada01', 'Ada', 'Anna']);
  });

  it('richiede un evento amministrativo e azzera dati e colonne cambiando evento', async () => {
    const fixture = setup('amministratore');
    http.expectOne('/lucisgest-api/eventi.php').flush({
      eventi: [{ id: 4, nome: 'Uno' }, { id: 5, nome: 'Due' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    http.expectNone('/lucisgest-api/utenti.php');
    const root: HTMLElement = fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const eventSelect = await loader.getHarness(MatSelectHarness.with({ selector: 'section mat-select' }));
    await eventSelect.clickOptions({ text: 'Uno' });
    http.expectOne('/lucisgest-api/utenti.php?id_evento=4').flush({
      evento: 'Uno', campi: [{ id: 1, nome: 'Forza', tipo: 'N' }],
      schede: [{ id: '7', nome_personaggio: 'Ada', userid: 'ada01', nome_giocatore: 'Anna', valori: { 1: '3' } }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const fields = await loader.getHarness(MatSelectHarness.with({ selector: '.fields-select mat-select' }));
    await fields.clickOptions({ text: 'Forza' });
    await fields.close();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('3');
    const userid = root.querySelector<HTMLButtonElement>('[aria-label="Riordina Userid"]')!;
    userid.click();
    userid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells[1].textContent?.trim()).toBe('ada01');

    await eventSelect.clickOptions({ text: 'Due' });
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Ada');
    http.expectOne('/lucisgest-api/utenti.php?id_evento=5').flush({
      evento: 'Due', campi: [{ id: 2, nome: 'Clan', tipo: 'L' }],
      schede: [{ id: '8', nome_personaggio: 'Bruno', userid: 'bruno02', nome_giocatore: 'Paolo', valori: { 2: 'Blu' } }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Forza');
    expect(root.querySelector('tbody')?.textContent).toContain('Bruno');
    expect(root.querySelector('tbody')?.textContent).not.toContain('Blu');
    await eventSelect.clickOptions({ text: 'Uno' });
    http.expectOne('/lucisgest-api/utenti.php?id_evento=4').flush({
      evento: 'Uno', campi: [{ id: 1, nome: 'Forza', tipo: 'N' }],
      schede: [{ id: '7', nome_personaggio: 'Ada', userid: 'ada01', nome_giocatore: 'Anna', valori: { 1: '3' } }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('Ada');
    expect(root.querySelector('tbody')?.textContent).not.toContain('3');
    expect(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells[1].textContent?.trim()).toBe('Ada');
  });

  it('consente di nascondere e ripristinare il nome giocatore anche senza campi personalizzati', async () => {
    const fixture = setup('gestore');
    http.expectOne('/lucisgest-api/utenti.php').flush({
      evento: 'Festival', campi: [],
      schede: [{ id: '7', nome_personaggio: 'Ada', userid: 'ada01', nome_giocatore: 'Anna', valori: {} }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['Ada', 'ada01', 'Anna']);
    await select.clickOptions({ text: 'Nome giocatore' });
    await select.close();
    fixture.detectChanges();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['Ada', 'ada01']);
    await select.clickOptions({ text: 'Nome giocatore' });
    await select.close();
    fixture.detectChanges();
    expect(Array.from(root.querySelector<HTMLTableRowElement>('tbody tr')!.cells, (cell) => cell.textContent?.trim()).slice(1))
      .toEqual(['Ada', 'ada01', 'Anna']);
  });

  it('mostra gli errori di accesso e permette di riprovare', async () => {
    const fixture = setup('gestore');
    http.expectOne('/lucisgest-api/utenti.php').flush(
      { error: 'Nessun evento associato al gestore' }, { status: 403, statusText: 'Forbidden' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Nessun evento associato');
    root.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne('/lucisgest-api/utenti.php').flush({ evento: 'Festival', campi: [], schede: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.textContent).toContain('Nessun utente registrato');
  });

  it('crea una scheda con campi dinamici e nome giocatore proposto', async () => {
    const fixture = setup('gestore');
    const data = {
      evento: 'Festival', prossimo_numero: 7,
      campi: [
        { id: 1, nome: 'Forza', tipo: 'N', minimo: 1, massimo: 5, opzioni: [] },
        { id: 2, nome: 'Clan', tipo: 'L', minimo: null, massimo: null, opzioni: [{ id: 4, etichetta: 'Blu' }] },
        { id: 3, nome: 'Coraggioso', tipo: 'A', minimo: null, massimo: null, opzioni: [] },
        { id: 4, nome: 'Mago', tipo: 'A', minimo: null, massimo: null, opzioni: [] },
      ], schede: [],
    };
    http.expectOne('/lucisgest-api/utenti.php').flush(data);
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const player = root.querySelector<HTMLInputElement>('[formControlName=nome_giocatore]')!;
    expect(player.value).toBe('Player7');
    expect(document.activeElement?.getAttribute('formControlName')).toBe('nome_personaggio');
    const form = root.querySelector<HTMLFormElement>('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(http.match({ method: 'POST' })).toHaveLength(0);

    const character = root.querySelector<HTMLInputElement>('[formControlName=nome_personaggio]')!;
    character.value = ' Ada ';
    character.dispatchEvent(new Event('input'));
    const numeric = root.querySelector<HTMLInputElement>('input[type=number]')!;
    numeric.value = '3';
    numeric.dispatchEvent(new Event('input'));
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const list = await loader.getHarness(MatSelectHarness.with({ selector: 'form mat-select' }));
    await list.clickOptions({ text: 'Blu' });
    const checkbox = await loader.getHarness(MatCheckboxHarness.with({ label: 'Coraggioso' }));
    await checkbox.check();
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    expect(request.request.body).toEqual({
      nome_personaggio: 'Ada', nome_giocatore: null, valori: { 1: 3, 2: 4, 3: true, 4: false },
    });
    request.flush({ ok: true }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/utenti.php').flush({ ...data, prossimo_numero: 8,
      schede: [{ id: '1', nome_personaggio: 'Ada', userid: 'ev1-id7', nome_giocatore: 'Player7', valori: {} }] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain('ev1-id7');
    expect(root.textContent).toContain('Scheda creata');
  });

  it('permette di lasciare vuoto un campo numerico opzionale', async () => {
    const fixture = setup('gestore');
    const data = {
      evento: 'Festival', prossimo_numero: 2,
      campi: [{ id: 5, nome: 'Bonus', tipo: 'O', minimo: 0, massimo: 10, opzioni: [] }],
      schede: [],
    };
    http.expectOne('/lucisgest-api/utenti.php').flush(data);
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    const character = root.querySelector<HTMLInputElement>('[formControlName=nome_personaggio]')!;
    character.value = 'Ada';
    character.dispatchEvent(new Event('input'));
    const numeric = root.querySelector<HTMLInputElement>('input[type=number]')!;
    expect(numeric.required).toBe(false);
    expect(numeric.min).toBe('0');
    const form = root.querySelector<HTMLFormElement>('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    expect(request.request.body).toEqual({
      nome_personaggio: 'Ada', nome_giocatore: null, valori: { 5: null },
    });
    request.flush({ ok: true }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/utenti.php').flush({ ...data, prossimo_numero: 3 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Scheda creata');

    root.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    const secondCharacter = root.querySelector<HTMLInputElement>('[formControlName=nome_personaggio]')!;
    secondCharacter.value = 'Ada zero';
    secondCharacter.dispatchEvent(new Event('input'));
    const zero = root.querySelector<HTMLInputElement>('input[type=number]')!;
    zero.value = '0';
    zero.dispatchEvent(new Event('input'));
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const zeroRequest = http.expectOne({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    expect(zeroRequest.request.body).toEqual({
      nome_personaggio: 'Ada zero', nome_giocatore: null, valori: { 5: 0 },
    });
    zeroRequest.flush({ ok: true }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/utenti.php').flush({ ...data, prossimo_numero: 4 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Scheda creata');
  });

  it('mantiene i dati inseriti dopo un errore e invia il nome modificato per l’evento scelto', async () => {
    const fixture = setup('amministratore');
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 4, nome: 'Uno' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const eventSelect = await loader.getHarness(MatSelectHarness);
    await eventSelect.clickOptions({ text: 'Uno' });
    http.expectOne('/lucisgest-api/utenti.php?id_evento=4').flush({
      evento: 'Uno', prossimo_numero: 2, campi: [], schede: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    const character = root.querySelector<HTMLInputElement>('[formControlName=nome_personaggio]')!;
    const player = root.querySelector<HTMLInputElement>('[formControlName=nome_giocatore]')!;
    character.value = 'Ada';
    character.dispatchEvent(new Event('input'));
    player.value = '  Anna  ';
    player.dispatchEvent(new Event('input'));
    const form = root.querySelector<HTMLFormElement>('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne({ method: 'POST', url: '/lucisgest-api/utenti.php' });
    expect(request.request.body).toEqual({
      id_evento: 4, nome_personaggio: 'Ada', nome_giocatore: 'Anna', valori: {},
    });
    request.flush({ error: 'Evento non disponibile' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Evento non disponibile');
    expect(character.value).toBe('Ada');
    expect(player.value).toBe('  Anna  ');
  });
});

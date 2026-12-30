import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatExpansionPanelHarness } from '@angular/material/expansion/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth.service';
import { Gestionemessaggi } from './gestionemessaggi';

describe('Gestionemessaggi', () => {
  let http: HttpTestingController;
  const users = {
    evento: 'Festival', campi: [{ id: 1, nome: 'Forza', tipo: 'N' }],
    schede: [
      { id: '7', nome_personaggio: 'Ada', userid: 'ada', nome_giocatore: 'Anna', valori: { 1: '3' } },
      { id: '8', nome_personaggio: 'Bruno', userid: 'bruno', nome_giocatore: 'Paolo', valori: {} },
    ],
  };
  const messages = [
    { id: '2', ora: '2026-12-30 12:00:00', mittente: 'Narrazione', destinatario: 'Tutti', testo: 'Nuovo' },
    { id: '1', ora: '2026-12-29 12:00:00', mittente: 'Ada', destinatario: 'Narrazione', testo: 'Precedente' },
  ];

  function setup(role: 'gestore' | 'amministratore') {
    TestBed.configureTestingModule({
      imports: [Gestionemessaggi],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(AuthService).user.set({ id: 1, userid: role, ruolo: role });
    http = TestBed.inject(HttpTestingController);
    return TestBed.createComponent(Gestionemessaggi);
  }

  function flushData(query = '') {
    http.expectOne(`/lucisgest-api/utenti.php${query}`).flush(users);
    http.expectOne(`/lucisgest-api/messaggi.php${query}`).flush({ messaggi: messages });
  }

  afterEach(() => http.verify());

  it('mostra i messaggi e invia ai soli selezionati mantenendo la selezione dopo un errore', async () => {
    const fixture = setup('gestore');
    flushData();
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(Array.from(root.querySelectorAll('table[aria-label="Messaggi dell\'evento"] tbody tr'))
      .map((row) => row.textContent)).toEqual([expect.stringContaining('Nuovo'), expect.stringContaining('Precedente')]);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const panel = await loader.getHarness(MatExpansionPanelHarness);
    await panel.expand();
    const fields = await loader.getHarness(MatSelectHarness.with({ selector: '.fields-select mat-select' }));
    await fields.clickOptions({ text: 'Forza' });
    await fields.close();
    expect(root.querySelector('app-tabella-utenti tbody')?.textContent).toContain('3');
    const checkbox = await loader.getHarness(MatCheckboxHarness.with({ selector: 'app-tabella-utenti tbody tr:first-child mat-checkbox' }));
    const textarea = root.querySelector<HTMLTextAreaElement>('textarea')!;
    const send = root.querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(send.disabled).toBe(true);
    textarea.value = '  Ciao  ';
    textarea.dispatchEvent(new Event('input'));
    await checkbox.check();
    fixture.detectChanges();
    expect(send.disabled).toBe(false);
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    let request = http.expectOne({ method: 'POST', url: '/lucisgest-api/messaggi.php' });
    expect(request.request.body).toEqual({ ids: ['7'], testo: 'Ciao' });
    request.flush({ error: 'Scheda non disponibile' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Scheda non disponibile');
    expect(await checkbox.isChecked()).toBe(true);
    expect(textarea.value).toBe('  Ciao  ');
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    request = http.expectOne({ method: 'POST', url: '/lucisgest-api/messaggi.php' });
    request.flush({ ok: true, notifiche_fallite: 0 }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/messaggi.php').flush({ messaggi: messages });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Messaggio inviato');
    expect(textarea.value).toBe('');
    expect(await checkbox.isChecked()).toBe(false);
    expect(send.disabled).toBe(true);
  });

  it('permette a un amministratore di selezionare tutti e cambia evento senza conservare la selezione', async () => {
    const fixture = setup('amministratore');
    http.expectOne('/lucisgest-api/eventi.php').flush({ eventi: [{ id: 4, nome: 'Uno' }, { id: 5, nome: 'Due' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const eventSelect = await loader.getHarness(MatSelectHarness.with({ selector: 'section mat-select' }));
    await eventSelect.clickOptions({ text: 'Uno' });
    flushData('?id_evento=4');
    await fixture.whenStable();
    await (await loader.getHarness(MatExpansionPanelHarness)).expand();
    await (await loader.getHarness(MatCheckboxHarness.with({ selector: 'app-tabella-utenti thead mat-checkbox' }))).check();
    const root: HTMLElement = fixture.nativeElement;
    const textarea = root.querySelector<HTMLTextAreaElement>('textarea')!;
    textarea.value = 'Avviso';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne({ method: 'POST', url: '/lucisgest-api/messaggi.php' });
    expect(request.request.body).toEqual({ id_evento: 4, ids: ['7', '8'], testo: 'Avviso' });
    request.flush({ ok: true, notifiche_fallite: 1 }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/messaggi.php?id_evento=4').flush({ messaggi: messages });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=status]')?.textContent).toContain('alcune notifiche push non sono state inviate');
    expect(textarea.value).toBe('');
    await (await loader.getHarness(MatCheckboxHarness.with({ selector: 'app-tabella-utenti tbody tr:first-child mat-checkbox' }))).check();
    await eventSelect.clickOptions({ text: 'Due' });
    flushData('?id_evento=5');
    await fixture.whenStable();
    await (await loader.getHarness(MatExpansionPanelHarness)).expand();
    expect(await (await loader.getHarness(MatCheckboxHarness.with({ selector: 'app-tabella-utenti tbody tr:first-child mat-checkbox' }))).isChecked()).toBe(false);
  });

  it('non ripropone il messaggio già inviato se il successivo aggiornamento fallisce', async () => {
    const fixture = setup('gestore');
    flushData();
    await fixture.whenStable();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    await (await loader.getHarness(MatExpansionPanelHarness)).expand();
    await (await loader.getHarness(MatCheckboxHarness.with({ selector: 'app-tabella-utenti tbody tr:first-child mat-checkbox' }))).check();
    const root: HTMLElement = fixture.nativeElement;
    const textarea = root.querySelector<HTMLTextAreaElement>('textarea')!;
    textarea.value = 'Ciao';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectOne({ method: 'POST', url: '/lucisgest-api/messaggi.php' }).flush({ ok: true, notifiche_fallite: 0 });
    await fixture.whenStable();
    http.expectOne('/lucisgest-api/messaggi.php').flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Messaggio inviato');
    expect(textarea.value).toBe('');
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
  });
});

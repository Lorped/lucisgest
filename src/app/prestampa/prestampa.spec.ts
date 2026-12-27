import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../auth.service';
import { Prestampa } from './prestampa';

describe('Prestampa', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Prestampa],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('prepara solo gli oggetti selezionati con quantità valide per la stampa del gestore', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'gestore', ruolo: 'gestore' });
    const fixture = TestBed.createComponent(Prestampa);
    http.expectOne('/lucisgest-api/oggetti.php').flush({
      evento: 'Festival', oggetti: [{ id: 1, nome: 'Libro' }, { id: 2, nome: 'Lanterna' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const submit = root.querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(submit.disabled).toBe(true);
    const checkbox = (await loader.getAllHarnesses(MatCheckboxHarness))[2];
    expect(await checkbox.getAriaLabel()).toBe('Seleziona Lanterna');
    await checkbox.check();
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    const quantity = root.querySelector<HTMLInputElement>('input[aria-label="Quantità per Lanterna"]')!;
    quantity.value = '11';
    quantity.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);
    expect(root.querySelector('[role=alert]')?.textContent).toContain('da 1 a 10');
    quantity.value = '10';
    quantity.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const form = root.querySelector<HTMLFormElement>('form')!;
    expect(form.getAttribute('action')).toBe('/lucisgest-api/stampaoggetti.php');
    expect(form.method).toBe('post');
    expect(form.target).toBe('_blank');
    expect(JSON.parse(form.querySelector<HTMLInputElement>('input[name=righe]')!.value))
      .toEqual([{ id_oggetto: 2, quantita: 10 }]);
    expect(form.querySelector('input[name=id_evento]')).toBeNull();
    expect(submit.disabled).toBe(false);
  });

  it('richiede un evento per l’amministratore e sostituisce la selezione cambiando evento', async () => {
    TestBed.inject(AuthService).user.set({ id: 2, userid: 'admin', ruolo: 'amministratore' });
    const fixture = TestBed.createComponent(Prestampa);
    http.expectOne('/lucisgest-api/eventi.php').flush({
      eventi: [{ id: 1, nome: 'Primo' }, { id: 2, nome: 'Secondo' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'Primo' });
    http.expectOne('/lucisgest-api/oggetti.php?id_evento=1').flush({
      evento: 'Primo', oggetti: [{ id: 1, nome: 'Libro' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    await (await loader.getAllHarnesses(MatCheckboxHarness))[1].check();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLInputElement>('input[name=id_evento]')!.value).toBe('1');
    await select.clickOptions({ text: 'Secondo' });
    http.expectOne('/lucisgest-api/oggetti.php?id_evento=2').flush({
      evento: 'Secondo', oggetti: [{ id: 2, nome: 'Lanterna' }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector<HTMLInputElement>('input[name=id_evento]')!.value).toBe('2');
    expect(root.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    expect(root.textContent).not.toContain('Libro');
  });

  it('mostra gli errori di caricamento senza presentare la selezione', async () => {
    TestBed.inject(AuthService).user.set({ id: 1, userid: 'gestore', ruolo: 'gestore' });
    const fixture = TestBed.createComponent(Prestampa);
    http.expectOne('/lucisgest-api/oggetti.php').flush(
      { error: 'Nessun evento associato al gestore' }, { status: 403, statusText: 'Forbidden' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Nessun evento associato al gestore');
    expect(root.querySelector('form')).toBeNull();
  });
});

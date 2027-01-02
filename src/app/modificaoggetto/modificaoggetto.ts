import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';
import { OpzioneOggetto, valoreOpzione } from '../opzione-oggetto';

interface Oggetto {
  id: number;
  barcode: string;
  nome: string;
  descrizione: string;
  domanda: string | null;
  r1: string | null;
  r2: string | null;
  enigma: string | null;
  soluzione: string | null;
  premio: string | null;
}

interface Frammento {
  id: number;
  nome: string;
  completamento: string;
  membri: { id: number; nome: string }[];
}

interface OggettoCollegabile {
  id: number;
  nome: string;
}

interface Campo {
  id: number;
  nome: string;
}

interface CampoNumerico extends Campo {
  tipo: 'N' | 'O';
  minimo: number;
  massimo: number;
}

interface CampoLista extends Campo {
  valori: ValoreLista[];
}

interface ValoreLista {
  id: number;
  etichetta: string;
}

@Component({
  selector: 'app-modificaoggetto',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './modificaoggetto.html',
  styleUrl: './modificaoggetto.css',
})
export class Modificaoggetto {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  private readonly optionsTitle = viewChild<ElementRef<HTMLHeadingElement>>('optionsTitle');
  private readonly fragmentSelect = viewChild<MatSelect>('fragmentSelect');
  private readonly removeFragmentButton = viewChild<ElementRef<HTMLButtonElement>>('removeFragmentButton');
  private readonly fragmentDeleteButton = viewChild<ElementRef<HTMLButtonElement>>('fragmentDeleteButton');
  private readonly id = this.parseId(this.route.snapshot.paramMap.get('id'), 2147483647);
  protected readonly eventId = this.auth.user()?.ruolo === 'amministratore'
    ? this.parseId(this.route.snapshot.queryParamMap.get('id_evento'), 2147483647) : null;
  protected readonly pending = signal(false);
  protected readonly oggetto = signal<Oggetto | null>(null);
  protected readonly evento = signal('');
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly frammento = signal<Frammento | null>(null);
  protected readonly oggettiCollegabili = signal<OggettoCollegabile[]>([]);
  protected readonly stagedFragmentIds = signal<number[]>([]);
  protected readonly selectedFragmentIds = signal<number[]>([]);
  protected readonly fragmentForm = new FormGroup({
    nomegruppo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150), (control) => control.value.trim() ? null : { blank: true }],
    }),
    completamento: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1024), (control) => control.value.trim() ? null : { blank: true }],
    }),
  });
  protected readonly selectedFragmentObjects = computed(() => {
    const selectedIds = this.selectedFragmentIds();
    return this.oggettiCollegabili().filter((oggetto) => selectedIds.includes(oggetto.id));
  });
  protected readonly selectableFragmentObjects = computed(() => {
    const selectedIds = this.selectedFragmentIds();
    return this.oggettiCollegabili().filter((oggetto) => !selectedIds.includes(oggetto.id));
  });
  protected readonly hasQuestion = computed(() => {
    const oggetto = this.oggetto();
    return oggetto !== null && [oggetto.domanda, oggetto.r1, oggetto.r2]
      .some((value) => typeof value === 'string' && value.trim().length > 0);
  });
  protected readonly hasEnigma = computed(() => {
    const oggetto = this.oggetto();
    return oggetto !== null && [oggetto.enigma, oggetto.soluzione, oggetto.premio]
      .some((value) => typeof value === 'string' && value.trim().length > 0);
  });
  protected readonly campi = signal<CampoNumerico[]>([]);
  protected readonly campiOpzionali = signal<CampoNumerico[]>([]);
  protected readonly attributi = signal<Campo[]>([]);
  protected readonly liste = signal<CampoLista[]>([]);
  protected readonly opzioni = signal<OpzioneOggetto[]>([]);
  protected readonly valoreOpzione = valoreOpzione;
  protected readonly form = new FormGroup({
    nome: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1024), (control) => control.value.trim() ? null : { blank: true }],
    }),
    descrizione: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(16000), (control) => control.value.trim() ? null : { blank: true }],
    }),
  });
  private readonly formValues = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly hasChanges = computed(() => {
    const oggetto = this.oggetto();
    const values = this.formValues();
    return oggetto !== null && (values.nome !== oggetto.nome || values.descrizione !== oggetto.descrizione);
  });
  protected readonly questionForm = new FormGroup({
    domanda: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1024)] }),
    r1: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1024)] }),
    r2: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1024)] }),
  });
  private readonly questionFormValues = toSignal(this.questionForm.valueChanges, {
    initialValue: this.questionForm.getRawValue(),
  });
  protected readonly hasQuestionChanges = computed(() => {
    const oggetto = this.oggetto();
    const values = this.questionFormValues();
    return oggetto !== null && (
      values.domanda !== (oggetto.domanda ?? '') || values.r1 !== (oggetto.r1 ?? '') || values.r2 !== (oggetto.r2 ?? '')
    );
  });
  protected readonly enigmaForm = new FormGroup({
    enigma: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1024)] }),
    soluzione: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1024)] }),
    premio: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1024)] }),
  });
  private readonly enigmaFormValues = toSignal(this.enigmaForm.valueChanges, {
    initialValue: this.enigmaForm.getRawValue(),
  });
  protected readonly hasEnigmaChanges = computed(() => {
    const oggetto = this.oggetto();
    const values = this.enigmaFormValues();
    return oggetto !== null && (
      values.enigma !== (oggetto.enigma ?? '')
      || values.soluzione !== (oggetto.soluzione ?? '')
      || values.premio !== (oggetto.premio ?? '')
    );
  });
  protected readonly optionForm = new FormGroup({
    id_campo: new FormControl<number | null>(null, Validators.required),
    valore: new FormControl<number | null>(null, [Validators.required, Validators.pattern(/^\d+$/)]),
    testo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1024), (control) => control.value.trim() ? null : { blank: true }],
    }),
  });
  private readonly selectedFieldId = toSignal(this.optionForm.controls.id_campo.valueChanges, { initialValue: null });
  protected readonly selectedField = computed(() => this.campi().find((campo) => campo.id === this.selectedFieldId()) ?? null);
  protected readonly optionalOptionForm = new FormGroup({
    id_campo: new FormControl<number | null>(null, Validators.required),
    valore: new FormControl<number | null>(null, [Validators.required, Validators.pattern(/^\d+$/)]),
    testo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1024), (control) => control.value.trim() ? null : { blank: true }],
    }),
  });
  private readonly selectedOptionalFieldId = toSignal(
    this.optionalOptionForm.controls.id_campo.valueChanges, { initialValue: null },
  );
  protected readonly selectedOptionalField = computed(() =>
    this.campiOpzionali().find((campo) => campo.id === this.selectedOptionalFieldId()) ?? null,
  );
  protected readonly attributeForm = new FormGroup({
    id_campo: new FormControl<number | null>(null, Validators.required),
    testo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1024), (control) => control.value.trim() ? null : { blank: true }],
    }),
  });
  private readonly selectedAttributeId = toSignal(this.attributeForm.controls.id_campo.valueChanges, { initialValue: null });
  protected readonly selectedAttribute = computed(() => this.attributi().find((campo) => campo.id === this.selectedAttributeId()) ?? null);
  protected readonly listForm = new FormGroup({
    id_campo: new FormControl<number | null>(null, Validators.required),
    valore: new FormControl<number | null>({ value: null, disabled: true }, Validators.required),
    testo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(1024), (control) => control.value.trim() ? null : { blank: true }],
    }),
  });
  private readonly selectedListId = toSignal(this.listForm.controls.id_campo.valueChanges, { initialValue: null });
  private readonly selectedListValueId = toSignal(this.listForm.controls.valore.valueChanges, { initialValue: null });
  protected readonly selectedList = computed(() => this.liste().find((campo) => campo.id === this.selectedListId()) ?? null);
  protected readonly selectedListValue = computed(() =>
    this.selectedList()?.valori.find((valore) => valore.id === this.selectedListValueId()) ?? null,
  );

  constructor() {
    afterNextRender(() => this.pageTitle().nativeElement.focus());
    void this.load();
  }

  protected async load(): Promise<void> {
    if (this.pending()) return;
    if (this.id === null || (this.auth.user()?.ruolo === 'amministratore' && this.eventId === null)) {
      this.error.set('Oggetto o evento non valido.');
      return;
    }
    this.setPending(true);
    this.error.set('');
    try {
      const response = await firstValueFrom(this.http.get<{
        evento: string; oggetto: Oggetto; campi_numerici: CampoNumerico[]; attributi: Campo[];
        liste: CampoLista[]; opzioni: OpzioneOggetto[]; frammento?: Frammento | null;
        oggetti_collegabili?: OggettoCollegabile[];
      }>(
        '/lucisgest-api/oggetti.php',
        { params: { id: this.id, ...this.eventSelection() } },
      ));
      this.evento.set(response.evento);
      this.oggetto.set(response.oggetto);
      this.campi.set(response.campi_numerici.filter((campo) => campo.tipo === 'N'));
      this.campiOpzionali.set(response.campi_numerici.filter((campo) => campo.tipo === 'O'));
      this.attributi.set(response.attributi);
      this.liste.set(response.liste);
      this.opzioni.set(response.opzioni);
      this.frammento.set(response.frammento ?? null);
      this.oggettiCollegabili.set(response.oggetti_collegabili ?? []);
      this.stagedFragmentIds.set([]);
      this.selectedFragmentIds.set([]);
      this.fragmentForm.reset();
      this.form.setValue({
        nome: response.oggetto.nome,
        descrizione: response.oggetto.descrizione,
      });
      this.questionForm.setValue({
        domanda: response.oggetto.domanda ?? '',
        r1: response.oggetto.r1 ?? '',
        r2: response.oggetto.r2 ?? '',
      });
      this.enigmaForm.setValue({
        enigma: response.oggetto.enigma ?? '',
        soluzione: response.oggetto.soluzione ?? '',
        premio: response.oggetto.premio ?? '',
      });
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected changeStagedFragmentSelection(value: unknown): void {
    if (!Array.isArray(value)) return;
    const availableIds = new Set(this.selectableFragmentObjects().map((oggetto) => oggetto.id));
    const selectedIds = value.filter((id): id is number => typeof id === 'number' && availableIds.has(id));
    this.stagedFragmentIds.set([...new Set(selectedIds)]);
    this.message.set('');
  }

  protected addFragmentSelection(): void {
    if (this.pending() || this.stagedFragmentIds().length === 0) return;
    this.selectedFragmentIds.update((ids) => [...new Set([...ids, ...this.stagedFragmentIds()])]);
    this.stagedFragmentIds.set([]);
    this.message.set('');
    if (this.selectableFragmentObjects().length === 0) {
      afterNextRender(() => this.removeFragmentButton()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  protected removeSelectedFragment(objectId: number): void {
    if (this.pending()) return;
    this.selectedFragmentIds.update((ids) => ids.filter((id) => id !== objectId));
    this.message.set('');
    afterNextRender(() => this.fragmentSelect()?.focus(), { injector: this.injector });
  }

  protected cancelFragmentSelection(): void {
    this.stagedFragmentIds.set([]);
    this.selectedFragmentIds.set([]);
    this.fragmentForm.reset();
    this.message.set('');
    afterNextRender(() => this.fragmentSelect()?.focus(), { injector: this.injector });
  }

  protected async createFragment(): Promise<void> {
    const selectedIds = this.selectedFragmentIds();
    const nomegruppo = this.fragmentForm.controls.nomegruppo.value.trim();
    const completamento = this.fragmentForm.controls.completamento.value.trim();
    if (this.pending() || !this.oggetto() || this.id === null || this.frammento() !== null
      || selectedIds.length === 0 || this.fragmentForm.invalid || !nomegruppo || !completamento) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    try {
      const response = await firstValueFrom(this.http.post<{ frammento: Frammento }>('/lucisgest-api/oggetti.php', {
        action: 'create_fragment',
        id: this.id,
        ...this.eventSelection(),
        other_ids: selectedIds,
        nomegruppo,
        completamento,
      }));
      this.frammento.set(response.frammento);
      this.oggettiCollegabili.update((items) => items.filter((item) => !selectedIds.includes(item.id)));
      this.stagedFragmentIds.set([]);
      this.selectedFragmentIds.set([]);
      this.fragmentForm.reset();
      this.message.set('Gruppo di frammenti creato.');
      afterNextRender(() => this.fragmentDeleteButton()?.nativeElement.focus(), { injector: this.injector });
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected async removeFragment(): Promise<void> {
    const frammento = this.frammento();
    if (this.pending() || !frammento || this.id === null
      || !window.confirm(`Eliminare il gruppo "${frammento.nome}"?`)) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'delete_fragment', id: this.id, ...this.eventSelection(),
      }));
      this.frammento.set(null);
      this.oggettiCollegabili.update((items) => {
        const byId = new Map(items.map((item) => [item.id, item]));
        for (const member of frammento.membri) {
          if (member.id !== this.id) byId.set(member.id, member);
        }
        return [...byId.values()].sort((first, second) => first.nome.localeCompare(second.nome) || first.id - second.id);
      });
      this.stagedFragmentIds.set([]);
      this.selectedFragmentIds.set([]);
      this.message.set('Gruppo di frammenti eliminato.');
      afterNextRender(() => this.fragmentSelect()?.focus(), { injector: this.injector });
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected updateOptionLimits(): void {
    this.message.set('');
    const campo = this.selectedField();
    this.optionForm.controls.valore.setValidators([
      Validators.required, Validators.pattern(/^\d+$/),
      ...(campo ? [Validators.min(campo.minimo), Validators.max(campo.massimo)] : []),
    ]);
    this.optionForm.controls.valore.updateValueAndValidity();
  }

  protected async addOption(): Promise<void> {
    const campo = this.selectedField();
    const { id_campo, valore, testo } = this.optionForm.getRawValue();
    if (this.pending() || !this.oggetto() || this.id === null || this.optionForm.invalid
      || !campo || id_campo === null || valore === null || !Number.isInteger(valore)
      || valore < campo.minimo || valore > campo.massimo) return;
    await this.createOption(id_campo, testo, () => {
      this.optionForm.reset();
      this.updateOptionLimits();
    }, valore);
  }

  protected updateOptionalOptionLimits(): void {
    this.message.set('');
    const campo = this.selectedOptionalField();
    this.optionalOptionForm.controls.valore.setValidators([
      Validators.required, Validators.pattern(/^\d+$/),
      ...(campo ? [Validators.min(0), Validators.max(campo.massimo)] : []),
    ]);
    this.optionalOptionForm.controls.valore.updateValueAndValidity();
  }

  protected async addOptionalOption(): Promise<void> {
    const campo = this.selectedOptionalField();
    const { id_campo, valore, testo } = this.optionalOptionForm.getRawValue();
    if (this.pending() || !this.oggetto() || this.id === null || this.optionalOptionForm.invalid
      || !campo || id_campo === null || valore === null || !Number.isInteger(valore)
      || valore < 0 || valore > campo.massimo) return;
    await this.createOption(id_campo, testo, () => {
      this.optionalOptionForm.reset();
      this.updateOptionalOptionLimits();
    }, valore);
  }

  protected async addAttributeOption(): Promise<void> {
    const { id_campo, testo } = this.attributeForm.getRawValue();
    if (this.attributeForm.invalid || id_campo === null || !this.selectedAttribute()) return;
    await this.createOption(id_campo, testo, () => {
      this.attributeForm.reset();
    });
  }

  protected changeList(): void {
    this.message.set('');
    this.listForm.controls.valore.reset();
    if (this.selectedList()?.valori.length && !this.pending()) this.listForm.controls.valore.enable();
    else this.listForm.controls.valore.disable();
  }

  protected async addListOption(): Promise<void> {
    const { id_campo, valore, testo } = this.listForm.getRawValue();
    if (this.listForm.invalid || id_campo === null || valore === null || !this.selectedListValue()) return;
    await this.createOption(id_campo, testo, () => {
      this.listForm.reset();
      this.changeList();
    }, valore);
  }

  private async createOption(id_campo: number, testo: string, reset: () => void, valore?: number): Promise<void> {
    if (this.pending() || !this.oggetto() || this.id === null) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    try {
      const response = await firstValueFrom(this.http.post<{ opzione: OpzioneOggetto }>('/lucisgest-api/oggetti.php', {
        action: 'add_option', id: this.id, ...this.eventSelection(), id_campo, testo: testo.trim(),
        ...(valore === undefined ? {} : { valore }),
      }));
      this.opzioni.update((opzioni) => [...opzioni, response.opzione]);
      reset();
      this.message.set('Opzione aggiunta.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  private setPending(pending: boolean): void {
    this.pending.set(pending);
    for (const control of [
      this.optionForm.controls.id_campo, this.optionalOptionForm.controls.id_campo,
      this.attributeForm.controls.id_campo, this.listForm.controls.id_campo,
    ]) {
      if (pending) control.disable({ emitEvent: false });
      else control.enable({ emitEvent: false });
    }
    if (pending || !this.selectedList()?.valori.length) this.listForm.controls.valore.disable({ emitEvent: false });
    else this.listForm.controls.valore.enable({ emitEvent: false });
  }

  protected async removeOption(opzione: OpzioneOggetto): Promise<void> {
    if (this.pending() || this.id === null || !window.confirm(`Eliminare l'opzione "${opzione.testo}"?`)) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'delete_option', id: this.id, ...this.eventSelection(), id_opzione: opzione.id,
      }));
      this.opzioni.update((opzioni) => opzioni.filter((item) => item.id !== opzione.id));
      this.message.set('Opzione eliminata.');
      afterNextRender(() => this.optionsTitle()?.nativeElement.focus(), { injector: this.injector });
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected async save(): Promise<void> {
    if (this.pending() || !this.oggetto() || this.id === null || this.form.invalid || !this.hasChanges()) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    const rawValues = this.form.getRawValue();
    const values = { nome: rawValues.nome.trim(), descrizione: rawValues.descrizione.trim() };
    const oggetto = this.oggetto();
    if (!oggetto) return;
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'update', id: this.id, ...this.eventSelection(),
        ...values,
        domanda: oggetto.domanda, r1: oggetto.r1, r2: oggetto.r2,
        enigma: oggetto.enigma, soluzione: oggetto.soluzione, premio: oggetto.premio,
      }));
      this.oggetto.update((oggetto) => oggetto === null ? null : { ...oggetto, ...values });
      this.form.setValue(values);
      this.message.set('Oggetto modificato.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected async saveQuestion(): Promise<void> {
    const oggetto = this.oggetto();
    if (this.pending() || !oggetto || this.id === null || this.questionForm.invalid || !this.hasQuestionChanges()) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    const rawValues = this.questionForm.getRawValue();
    const values = {
      domanda: rawValues.domanda.trim() || null,
      r1: rawValues.r1.trim() || null,
      r2: rawValues.r2.trim() || null,
    };
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'update', id: this.id, ...this.eventSelection(),
        nome: oggetto.nome, descrizione: oggetto.descrizione, ...values,
        enigma: oggetto.enigma, soluzione: oggetto.soluzione, premio: oggetto.premio,
      }));
      this.oggetto.update((item) => item === null ? null : { ...item, ...values });
      this.questionForm.setValue({
        domanda: values.domanda ?? '',
        r1: values.r1 ?? '',
        r2: values.r2 ?? '',
      });
      this.message.set('Domanda e risposte salvate.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected async clearQuestion(): Promise<void> {
    const oggetto = this.oggetto();
    if (this.pending() || !oggetto || this.id === null
      || !window.confirm('Eliminare la domanda e le risposte associate?')) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'update', id: this.id, ...this.eventSelection(),
        nome: oggetto.nome, descrizione: oggetto.descrizione,
        domanda: null, r1: null, r2: null,
        enigma: oggetto.enigma, soluzione: oggetto.soluzione, premio: oggetto.premio,
      }));
      this.oggetto.update((item) => item === null ? null : { ...item, domanda: null, r1: null, r2: null });
      this.questionForm.reset();
      this.message.set('Domanda eliminata.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected async saveEnigma(): Promise<void> {
    const oggetto = this.oggetto();
    if (this.pending() || !oggetto || this.id === null || this.enigmaForm.invalid || !this.hasEnigmaChanges()) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    const rawValues = this.enigmaForm.getRawValue();
    const values = {
      enigma: rawValues.enigma.trim() || null,
      soluzione: rawValues.soluzione.trim() || null,
      premio: rawValues.premio.trim() || null,
    };
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'update', id: this.id, ...this.eventSelection(),
        nome: oggetto.nome, descrizione: oggetto.descrizione,
        domanda: oggetto.domanda, r1: oggetto.r1, r2: oggetto.r2, ...values,
      }));
      this.oggetto.update((item) => item === null ? null : { ...item, ...values });
      this.enigmaForm.setValue({
        enigma: values.enigma ?? '',
        soluzione: values.soluzione ?? '',
        premio: values.premio ?? '',
      });
      this.message.set('Enigma, soluzione e premio salvati.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  protected async clearEnigma(): Promise<void> {
    const oggetto = this.oggetto();
    if (this.pending() || !oggetto || this.id === null
      || !window.confirm('Eliminare l’enigma, la soluzione e il premio associati?')) return;
    this.setPending(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'update', id: this.id, ...this.eventSelection(),
        nome: oggetto.nome, descrizione: oggetto.descrizione,
        domanda: oggetto.domanda, r1: oggetto.r1, r2: oggetto.r2,
        enigma: null, soluzione: null, premio: null,
      }));
      this.oggetto.update((item) => item === null
        ? null : { ...item, enigma: null, soluzione: null, premio: null });
      this.enigmaForm.reset();
      this.message.set('Enigma, soluzione e premio eliminati.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.setPending(false);
    }
  }

  private eventSelection(): { id_evento: number } | Record<string, never> {
    return this.eventId === null ? {} : { id_evento: this.eventId };
  }

  private parseId(value: string | null, max: number): number | null {
    if (value === null || !/^[1-9]\d*$/.test(value)) return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id <= max ? id : null;
  }

  private showError(error: unknown): void {
    if (error instanceof HttpErrorResponse && [400, 403, 404, 409, 503].includes(error.status)
      && typeof error.error?.error === 'string') {
      this.error.set(error.error.error);
    } else {
      this.error.set('Operazione non disponibile. Verifica la sessione e riprova.');
    }
  }
}

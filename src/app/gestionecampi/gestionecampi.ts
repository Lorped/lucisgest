import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';

type TipoCampo = 'N' | 'O' | 'L' | 'A';

interface Evento {
  id: number;
  nome: string;
}

const emptyField = { nome: '', tipo: 'N' as TipoCampo, minimo: '', massimo: '', opzioni: '' };

interface Campo {
  id: number;
  nome: string;
  tipo: TipoCampo;
  minimo: number | string | null;
  massimo: number | string | null;
  opzioni: string[];
  dettaglio_opzioni: Opzione[];
}

interface Opzione {
  id: number;
  etichetta: string;
  utilizzi: number;
  utilizzi_oggetti: number;
}

interface LimitConfirmation {
  minimo: number;
  massimo: number;
  nuovo_minimo: number;
  nuovo_massimo: number;
  schede: number;
  fuori: number;
}

function isLimitConfirmation(value: unknown): value is LimitConfirmation {
  if (typeof value !== 'object' || value === null) return false;
  return 'minimo' in value && typeof value.minimo === 'number'
    && 'massimo' in value && typeof value.massimo === 'number'
    && 'nuovo_minimo' in value && typeof value.nuovo_minimo === 'number'
    && 'nuovo_massimo' in value && typeof value.nuovo_massimo === 'number'
    && 'schede' in value && typeof value.schede === 'number'
    && 'fuori' in value && typeof value.fuori === 'number';
}

function validNameAndLimits(values: { nome: string; tipo: TipoCampo; minimo: string; massimo: string }): ValidationErrors | null {
  const { nome, tipo, minimo, massimo } = values;
  if (!nome.trim()) return { nome: true };
  if (tipo === 'N') {
    const integer = /^[0-9]+$/;
    if (!integer.test(minimo) || !integer.test(massimo)
      || Number(massimo) > 2147483647 || Number(minimo) >= Number(massimo)) {
      return { limiti: true };
    }
  } else if (tipo === 'O') {
    if (!/^[0-9]+$/.test(massimo) || Number(massimo) < 1 || Number(massimo) > 2147483647) {
      return { limiti: true };
    }
  }
  return null;
}

function validField(control: AbstractControl): ValidationErrors | null {
  const values = control.getRawValue();
  const error = validNameAndLimits(values);
  if (error) return error;
  if (values.tipo === 'L') {
    const options = values.opzioni.split('\n').map((value: string) => value.trim());
    if (options.length === 0 || options.some((value: string) => !value || [...value].length > 150)) {
      return { opzioni: true };
    }
  }
  return null;
}

function optionControl(option?: Opzione) {
  return new FormGroup({
    id: new FormControl<number | null>(option?.id ?? null),
    etichetta: new FormControl(option?.etichetta ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150), (control) => control.value.trim() ? null : { blank: true }],
    }),
    utilizzi: new FormControl(option?.utilizzi ?? 0, { nonNullable: true }),
    utilizzi_oggetti: new FormControl(option?.utilizzi_oggetti ?? 0, { nonNullable: true }),
  });
}

@Component({
  selector: 'app-gestionecampi',
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './gestionecampi.html',
  styleUrl: './gestionecampi.css',
})
export class Gestionecampi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  private readonly editName = viewChild<ElementRef<HTMLInputElement>>('editName');
  protected readonly evento = signal('');
  protected readonly isAdmin = computed(() => this.auth.user()?.ruolo === 'amministratore');
  protected readonly eventi = signal<Evento[]>([]);
  protected readonly eventsLoaded = signal(false);
  protected readonly selectedEventId = signal<number | null>(null);
  protected readonly campi = signal<Campo[]>([]);
  protected readonly loaded = signal(false);
  protected readonly bloccato = signal(false);
  protected readonly pending = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly editing = signal<Campo | null>(null);
  protected readonly form = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    tipo: new FormControl<TipoCampo>('N', { nonNullable: true }),
    minimo: new FormControl('', { nonNullable: true }),
    massimo: new FormControl('', { nonNullable: true }),
    opzioni: new FormControl('', { nonNullable: true }),
  }, { validators: validField });
  protected readonly editForm = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    tipo: new FormControl<TipoCampo>('N', { nonNullable: true }),
    minimo: new FormControl('', { nonNullable: true }),
    massimo: new FormControl('', { nonNullable: true }),
    opzioni: new FormArray<ReturnType<typeof optionControl>>([]),
  }, { validators: (control) => {
    const values = control.getRawValue();
    return validNameAndLimits(values) ?? (values.tipo === 'L' && values.opzioni.length === 0 ? { opzioni: true } : null);
  } });
  private readonly createValues = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  private readonly editValues = toSignal(this.editForm.valueChanges, { initialValue: this.editForm.value });
  private readonly editBaseline = signal('');
  protected readonly createHasChanges = computed(() => {
    this.createValues();
    return JSON.stringify(this.form.getRawValue()) !== JSON.stringify(emptyField);
  });
  protected readonly editHasChanges = computed(() => {
    this.editValues();
    return this.editing() !== null && JSON.stringify(this.editForm.getRawValue()) !== this.editBaseline();
  });
  protected readonly hasPendingChanges = computed(() => this.createHasChanges() || this.editHasChanges());
  protected readonly tipo = signal<TipoCampo>('N');

  constructor() {
    this.form.controls.tipo.valueChanges.subscribe((tipo) => this.tipo.set(tipo));
    afterNextRender(() => this.pageTitle().nativeElement.focus());
    if (this.isAdmin()) void this.loadEvents();
    else void this.load();
  }

  protected async loadEvents(): Promise<void> {
    this.pending.set(true);
    this.error.set('');
    try {
      const response = await firstValueFrom(this.http.get<{ eventi: Evento[] }>('/lucisgest-api/eventi.php'));
      this.eventi.set(response.eventi.map((evento) => ({ ...evento, id: Number(evento.id) })));
      this.eventsLoaded.set(true);
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected changeEvent(event: MatSelectChange): void {
    const id: number | null = event.value;
    if (this.pending() || this.hasPendingChanges()) return;
    if (id !== null && !this.eventi().some((item) => item.id === id)) {
      this.error.set('Evento non valido.');
      return;
    }
    this.selectedEventId.set(id);
    this.evento.set('');
    this.campi.set([]);
    this.loaded.set(false);
    this.bloccato.set(false);
    this.editing.set(null);
    this.error.set('');
    this.message.set('');
    if (id !== null) void this.load();
  }

  protected async load(): Promise<void> {
    const id = this.selectedEventId();
    if (this.isAdmin() && id === null) {
      this.error.set('Seleziona un evento.');
      return;
    }
    this.pending.set(true);
    this.error.set('');
    try {
      const response = await firstValueFrom(this.http.get<{ evento: string; bloccato: boolean; campi: Campo[] }>(
        '/lucisgest-api/campi.php', { params: this.isAdmin() && id !== null ? { id_evento: id } : {} },
      ));
      this.evento.set(response.evento);
      this.bloccato.set(response.bloccato);
      this.campi.set(response.campi);
      this.loaded.set(true);
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async create(): Promise<void> {
    if (this.pending() || !this.loaded() || this.bloccato() || this.form.invalid) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    const values = this.form.getRawValue();
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/campi.php', {
        ...this.eventSelection(),
        nome: values.nome.trim(),
        tipo: values.tipo,
        minimo: values.tipo === 'N' ? values.minimo : values.tipo === 'O' ? '0' : null,
        massimo: values.tipo === 'N' || values.tipo === 'O' ? values.massimo : null,
        opzioni: values.tipo === 'L' ? values.opzioni.split('\n').map((value) => value.trim()) : [],
      }));
      this.form.reset(emptyField);
      this.message.set('Campo creato.');
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected cancelCreate(): void {
    this.form.reset(emptyField);
    this.focusAfterRender('nome');
  }

  protected startEdit(campo: Campo): void {
    if (this.pending()) return;
    if (this.isAdmin() && this.editHasChanges()) {
      this.error.set('Salva o annulla le modifiche al campo prima di modificarne un altro.');
      return;
    }
    this.error.set('');
    this.message.set('');
    if (campo.tipo === 'L' && !Array.isArray(campo.dettaglio_opzioni)) {
      this.error.set('Dettagli della lista non disponibili. Ricarica i campi e riprova.');
      return;
    }
    this.editing.set(campo);
    const options = this.editForm.controls.opzioni;
    options.clear();
    if (campo.tipo === 'L') {
      for (const option of campo.dettaglio_opzioni) options.push(optionControl(option));
    }
    this.editForm.reset({
      nome: campo.nome,
      tipo: campo.tipo,
      minimo: campo.tipo === 'O' ? '0' : campo.minimo === null ? '' : String(campo.minimo),
      massimo: campo.massimo === null ? '' : String(campo.massimo),
      opzioni: options.getRawValue(),
    });
    this.editBaseline.set(JSON.stringify(this.editForm.getRawValue()));
    afterNextRender(() => this.editName()?.nativeElement.focus(), { injector: this.injector });
  }

  protected addOption(campo: Campo): void {
    const options = this.editForm.controls.opzioni;
    options.push(optionControl());
    this.focusAfterRender(`edit-option-${campo.id}-${options.length - 1}`);
  }

  protected removeOption(campo: Campo, index: number): void {
    const options = this.editForm.controls.opzioni;
    if (options.at(index).controls.utilizzi.value > 0) {
      this.error.set('Il valore è utilizzato nelle schede e non può essere eliminato.');
      return;
    }
    if (options.at(index).controls.utilizzi_oggetti.value > 0) {
      this.error.set('Il valore è utilizzato negli oggetti e non può essere eliminato.');
      return;
    }
    options.removeAt(index);
    this.focusAfterRender(options.length > 0
      ? `edit-option-${campo.id}-${Math.min(index, options.length - 1)}`
      : `add-option-${campo.id}`);
  }

  protected cancelEdit(): void {
    const id = this.editing()?.id;
    this.editing.set(null);
    if (id !== undefined) this.focusAfterRender(`edit-${id}`);
  }

  protected async update(): Promise<void> {
    const campo = this.editing();
    if (!campo || this.pending() || this.editForm.invalid) return;
    const values = this.editForm.getRawValue();
    const body = {
      action: 'update',
      ...this.eventSelection(),
      id: campo.id,
      nome: values.nome.trim(),
      minimo: campo.tipo === 'N' ? values.minimo : campo.tipo === 'O' ? '0' : null,
      massimo: campo.tipo === 'N' || campo.tipo === 'O' ? values.massimo : null,
      ...(campo.tipo === 'L' ? {
        opzioni: values.opzioni.map((option) => ({ id: option.id, etichetta: option.etichetta.trim() })),
        opzioni_originali: campo.dettaglio_opzioni.map(({ id, etichetta }) => ({ id, etichetta })),
      } : {}),
    };
    let confirmation: LimitConfirmation | null = null;
    let optionConfirmation: string | null = null;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      while (true) {
        try {
          await firstValueFrom(this.http.post('/lucisgest-api/campi.php', {
            ...body, conferma: confirmation,
            ...(campo.tipo === 'L' ? { conferma_opzioni: optionConfirmation } : {}),
          }));
          break;
        } catch (error) {
          if (error instanceof HttpErrorResponse && error.status === 409
            && error.error?.code === 'CONFERMA_OPZIONI'
            && typeof error.error?.conferma_opzioni === 'string' && typeof error.error?.schede === 'number') {
            const text = `Schede con valori rinominati: ${error.error.schede}. `
              + 'Il nuovo testo sarà visualizzato anche in queste schede. Confermi la modifica?';
            if (!window.confirm(text)) return;
            optionConfirmation = error.error.conferma_opzioni;
            continue;
          }
          if (!(error instanceof HttpErrorResponse) || error.status !== 409
            || error.error?.code !== 'CONFERMA_LIMITI' || !isLimitConfirmation(error.error?.conferma)) throw error;
          const preview = error.error.conferma;
          const text = `Schede presenti per l'evento: ${preview.schede}. `
            + `Valori fuori dai nuovi limiti: ${preview.fuori}. Saranno adeguati al minimo o al massimo. `
            + 'Confermi la modifica?';
          if (!window.confirm(text)) return;
          confirmation = preview;
        }
      }
      this.editing.set(null);
      this.message.set('Campo modificato.');
      await this.load();
      this.focusAfterRender(`edit-${campo.id}`);
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async remove(campo: Campo): Promise<void> {
    if (this.pending() || !window.confirm(
      `Eliminare il campo "${campo.nome}"? Saranno eliminati anche i suoi valori in tutte le schede.`,
    )) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/campi.php', {
        action: 'delete', id: campo.id, ...this.eventSelection(),
      }));
      if (this.editing()?.id === campo.id) this.editing.set(null);
      this.message.set('Campo eliminato.');
      await this.load();
      this.focusAfterRender('fields-title');
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  private focusAfterRender(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }

  private eventSelection(): { id_evento: number | null } | Record<string, never> {
    return this.isAdmin() ? { id_evento: this.selectedEventId() } : {};
  }

  private showError(error: unknown): void {
    if (error instanceof HttpErrorResponse && [400, 403, 404, 409].includes(error.status)
      && typeof error.error?.error === 'string') {
      this.error.set(error.error.error);
    } else {
      this.error.set('Operazione non disponibile. Verifica la sessione e riprova.');
    }
  }
}

import { NgTemplateOutlet } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';

interface Evento {
  id: number;
  nome: string;
}

interface Campo {
  id: number;
  nome: string;
  tipo: 'N' | 'O' | 'L' | 'A';
  minimo: number | null;
  massimo: number | null;
  opzioni: { id: number; etichetta: string }[];
}

interface Scheda {
  id: string;
  nome_personaggio: string;
  userid: string;
  nome_giocatore: string;
  valori: Record<string, string | null>;
}

@Component({
  selector: 'app-gestioneutenti',
  imports: [RouterLink, NgTemplateOutlet, ReactiveFormsModule, CdkDrag, CdkDragHandle, CdkDropList,
    MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatTableModule],
  templateUrl: './gestioneutenti.html',
  styleUrl: './gestioneutenti.css',
})
export class Gestioneutenti {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private restoringColumnFocus = false;
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  private readonly characterInput = viewChild<ElementRef<HTMLInputElement>>('characterInput');
  private readonly addButton = viewChild<ElementRef<HTMLButtonElement>>('addButton');
  private readonly usersTable = viewChild<unknown, ElementRef<HTMLTableElement>>('usersTable', { read: ElementRef });
  protected readonly isAdmin = computed(() => this.auth.user()?.ruolo === 'amministratore');
  protected readonly eventi = signal<Evento[]>([]);
  protected readonly eventsLoaded = signal(false);
  protected readonly selectedEventId = signal<number | null>(null);
  protected readonly evento = signal('');
  protected readonly campi = signal<Campo[]>([]);
  protected readonly schede = signal<Scheda[]>([]);
  protected readonly selectedIds = signal<Set<string>>(new Set());
  protected readonly allSelected = computed(() =>
    this.schede().length > 0 && this.schede().every((scheda) => this.selectedIds().has(scheda.id)),
  );
  protected readonly displayedColumns = computed(() => ['selezione', ...this.columns()]);
  protected readonly selectedColumns = signal<string[]>(['giocatore']);
  protected readonly selectedFields = computed(() =>
    this.campi().filter((campo) => this.selectedColumns().includes(`campo-${campo.id}`)),
  );
  protected readonly columns = signal(['personaggio', 'userid', 'giocatore']);
  protected readonly reorderMessage = signal('');
  protected readonly keyboardColumn = signal<string | null>(null);
  protected readonly pending = signal(false);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly creating = signal(false);
  protected readonly nextNumber = signal(1);
  private suggestedPlayer = '';
  protected readonly form = new FormGroup({
    nome_personaggio: new FormControl('', { nonNullable: true, validators: [
      Validators.required, Validators.maxLength(150), (control) => control.value.trim() ? null : { blank: true },
    ] }),
    nome_giocatore: new FormControl('', { nonNullable: true, validators: [
      Validators.required, Validators.maxLength(150), (control) => control.value.trim() ? null : { blank: true },
    ] }),
    valori: new FormRecord<FormControl<number | boolean | null>>({}),
  });

  constructor() {
    afterNextRender(() => this.pageTitle().nativeElement.focus());
    if (this.isAdmin()) void this.loadEvents();
    else void this.load();
  }

  protected async loadEvents(): Promise<void> {
    if (this.pending()) return;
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
    if (this.pending() || this.creating() || (id !== null && !this.eventi().some((evento) => evento.id === id))) return;
    this.selectedEventId.set(id);
    this.evento.set('');
    this.campi.set([]);
    this.schede.set([]);
    this.selectedIds.set(new Set());
    this.selectedColumns.set(['giocatore']);
    this.columns.set(['personaggio', 'userid', 'giocatore']);
    this.reorderMessage.set('');
    this.keyboardColumn.set(null);
    this.creating.set(false);
    this.message.set('');
    this.loaded.set(false);
    this.error.set('');
    if (id !== null) void this.load();
  }

  protected async load(): Promise<void> {
    if (this.pending()) return;
    const id = this.selectedEventId();
    if (this.isAdmin() && id === null) {
      this.error.set('Seleziona un evento.');
      return;
    }
    this.pending.set(true);
    this.error.set('');
    try {
      const response = await firstValueFrom(this.http.get<{ evento: string; campi: Campo[]; schede: Scheda[]; prossimo_numero: number }>(
        '/lucisgest-api/utenti.php', { params: this.isAdmin() && id !== null ? { id_evento: id } : {} },
      ));
      this.evento.set(response.evento);
      this.campi.set(response.campi);
      this.schede.set(response.schede);
      this.selectedIds.update((ids) => new Set(response.schede.filter((scheda) => ids.has(scheda.id)).map((scheda) => scheda.id)));
      this.nextNumber.set(response.prossimo_numero);
      this.loaded.set(true);
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected startCreate(): void {
    this.error.set('');
    this.message.set('');
    this.suggestedPlayer = `Player${this.nextNumber()}`;
    const controls: Record<string, FormControl<number | boolean | null>> = {};
    for (const campo of this.campi()) {
      controls[campo.id] = campo.tipo === 'A'
        ? new FormControl<number | boolean | null>(false)
        : new FormControl<number | boolean | null>(null, {
          validators: campo.tipo === 'N'
            ? [Validators.required, Validators.min(campo.minimo!), Validators.max(campo.massimo!),
              (control) => Number.isInteger(control.value) ? null : { integer: true }]
            : campo.tipo === 'O'
              ? [Validators.min(0), Validators.max(campo.massimo!),
                (control) => control.value === null || Number.isInteger(control.value) ? null : { integer: true }]
              : [Validators.required],
        });
    }
    this.form.setControl('valori', new FormRecord(controls));
    this.form.controls.nome_personaggio.reset('');
    this.form.controls.nome_giocatore.reset(this.suggestedPlayer);
    this.creating.set(true);
    afterNextRender(() => this.characterInput()?.nativeElement.focus(), { injector: this.injector });
  }

  protected cancelCreate(): void {
    this.creating.set(false);
    this.error.set('');
    afterNextRender(() => this.addButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected async create(): Promise<void> {
    if (this.pending()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const values = this.form.getRawValue();
    this.pending.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/utenti.php', {
        ...(this.isAdmin() ? { id_evento: this.selectedEventId() } : {}),
        nome_personaggio: values.nome_personaggio.trim(),
        nome_giocatore: values.nome_giocatore === this.suggestedPlayer ? null : values.nome_giocatore.trim(),
        valori: values.valori,
      }));
      this.creating.set(false);
      this.message.set('Scheda creata.');
    } catch (error) {
      this.showError(error);
      return;
    } finally {
      this.pending.set(false);
    }
    await this.load();
    afterNextRender(() => this.addButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected changeFields(event: MatSelectChange): void {
    const selected: string[] = event.value;
    this.selectedColumns.set(selected);
    const keyboardColumn = this.keyboardColumn();
    if (keyboardColumn && !selected.includes(keyboardColumn)
      && keyboardColumn !== 'personaggio' && keyboardColumn !== 'userid') {
      this.keyboardColumn.set(null);
    }
    this.columns.update((columns) => {
      const visible = columns.filter((column) =>
        column === 'personaggio' || column === 'userid' || selected.includes(column),
      );
      return [...visible, ...selected.filter((column) => !visible.includes(column))];
    });
  }

  protected selectAll(checked: boolean): void {
    this.selectedIds.set(new Set(checked ? this.schede().map((scheda) => scheda.id) : []));
  }

  protected selectSheet(id: string, checked: boolean): void {
    this.selectedIds.update((current) => {
      const selected = new Set(current);
      if (checked) selected.add(id);
      else selected.delete(id);
      return selected;
    });
  }

  protected async deleteSelected(): Promise<void> {
    const ids = [...this.selectedIds()];
    if (this.pending() || ids.length === 0 || !window.confirm(
      `Rimuovere ${ids.length} schede selezionate? Saranno eliminati anche i valori, i messaggi e le scansioni collegati. L'operazione non può essere annullata.`,
    )) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/utenti.php', {
        action: 'delete', ids, ...(this.isAdmin() ? { id_evento: this.selectedEventId() } : {}),
      }));
      const deleted = new Set(ids);
      this.schede.update((schede) => schede.filter((scheda) => !deleted.has(scheda.id)));
      this.selectedIds.set(new Set());
      this.message.set('Schede selezionate rimosse.');
    } catch (error) {
      this.showError(error);
      return;
    } finally {
      this.pending.set(false);
    }
    await this.load();
    afterNextRender(() => this.pageTitle().nativeElement.focus(), { injector: this.injector });
  }

  protected dropColumn(event: CdkDragDrop<string[], string[], string>): void {
    if (!event.isPointerOverContainer || event.previousIndex === event.currentIndex) return;
    this.reorderColumns(event.previousIndex, event.currentIndex);
  }

  protected toggleKeyboardReorder(column: string, event: MouseEvent): void {
    if (event.detail !== 0) return;
    const active = this.keyboardColumn() !== column;
    this.keyboardColumn.set(active ? column : null);
    this.reorderMessage.set(active
      ? 'Riordino attivato. Usa le frecce sinistra e destra per spostare la colonna.'
      : 'Riordino terminato.');
  }

  protected handleColumnKey(column: string, event: KeyboardEvent): void {
    if (this.keyboardColumn() !== column) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.keyboardColumn.set(null);
      this.reorderMessage.set('Riordino terminato.');
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.moveColumn(column, event.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  protected endKeyboardReorder(column: string): void {
    if (!this.restoringColumnFocus && this.keyboardColumn() === column) {
      this.keyboardColumn.set(null);
    }
  }

  private moveColumn(column: string, direction: -1 | 1): void {
    const index = this.columns().indexOf(column);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= this.columns().length) return;
    this.restoringColumnFocus = true;
    this.reorderColumns(index, target);
    afterNextRender(() => {
      const headers = this.usersTable()?.nativeElement.querySelectorAll<HTMLTableCellElement>('th[data-column-id]');
      const header = Array.from(headers ?? []).find((item) => item.dataset['columnId'] === column);
      header?.querySelector<HTMLButtonElement>('button.column-title')?.focus();
      this.restoringColumnFocus = false;
    }, { injector: this.injector });
  }

  private reorderColumns(from: number, to: number): void {
    const columns = [...this.columns()];
    const column = columns[from];
    if (column === undefined || to < 0 || to >= columns.length) return;
    moveItemInArray(columns, from, to);
    this.columns.set(columns);
    const label = column === 'personaggio' ? 'Nome personaggio'
      : column === 'userid' ? 'Userid'
        : column === 'giocatore' ? 'Nome giocatore'
          : this.campi().find((campo) => `campo-${campo.id}` === column)?.nome;
    this.reorderMessage.set(`Colonna ${label ?? column} spostata in posizione ${to + 1} di ${columns.length}.`);
  }

  protected fieldValue(scheda: Scheda, campo: Campo): string {
    return scheda.valori[campo.id] ?? (campo.tipo === 'A' ? 'No' : '—');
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

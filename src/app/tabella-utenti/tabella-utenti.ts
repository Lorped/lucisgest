import { NgTemplateOutlet } from '@angular/common';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, model, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

export interface Campo {
  id: number;
  nome: string;
  tipo: 'N' | 'O' | 'L' | 'A';
  minimo: number | null;
  massimo: number | null;
  opzioni: { id: number; etichetta: string }[];
}

export interface Scheda {
  id: string;
  nome_personaggio: string;
  userid: string;
  nome_giocatore: string;
  valori: Record<string, string | null>;
}

@Component({
  selector: 'app-tabella-utenti',
  imports: [NgTemplateOutlet, CdkDrag, CdkDragHandle, CdkDropList, MatButtonModule, MatCheckboxModule,
    MatFormFieldModule, MatSelectModule, MatTableModule],
  templateUrl: './tabella-utenti.html',
  styleUrl: './tabella-utenti.css',
})
export class TabellaUtenti {
  readonly campi = input.required<Campo[]>();
  readonly schede = input.required<Scheda[]>();
  readonly pending = input(false);
  readonly selectedIds = model<Set<string>>(new Set());
  private readonly injector = inject(Injector);
  private restoringColumnFocus = false;
  private readonly usersTable = viewChild<unknown, ElementRef<HTMLTableElement>>('usersTable', { read: ElementRef });
  protected readonly allSelected = computed(() =>
    this.schede().length > 0 && this.schede().every((scheda) => this.selectedIds().has(scheda.id)));
  protected readonly selectedColumns = signal<string[]>(['giocatore']);
  protected readonly selectedFields = computed(() =>
    this.campi().filter((campo) => this.selectedColumns().includes(`campo-${campo.id}`)));
  protected readonly columns = signal(['personaggio', 'userid', 'giocatore']);
  protected readonly displayedColumns = computed(() => ['selezione', ...this.columns()]);
  protected readonly reorderMessage = signal('');
  protected readonly keyboardColumn = signal<string | null>(null);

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
        column === 'personaggio' || column === 'userid' || selected.includes(column));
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
    if (!this.restoringColumnFocus && this.keyboardColumn() === column) this.keyboardColumn.set(null);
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
}

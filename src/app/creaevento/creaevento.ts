import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { firstValueFrom } from 'rxjs';

interface Evento {
  id: number;
  nome: string;
  status: 'attivo' | 'onhold';
  gestore: string;
}

@Component({
  selector: 'app-creaevento',
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, MatSlideToggleModule],
  templateUrl: './creaevento.html',
  styleUrl: './creaevento.css',
})
export class Creaevento {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  protected readonly eventi = signal<Evento[]>([]);
  protected readonly deleteTarget = signal<Evento | null>(null);
  protected readonly deleteConfirmed = signal(false);
  protected readonly loaded = signal(false);
  protected readonly pending = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly showCreatePassword = signal(false);
  protected readonly showResetPassword = signal(false);
  protected readonly form = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    gestore: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(72)] }),
  });
  protected readonly passwordForm = new FormGroup({
    id: new FormControl<number | null>(null, Validators.required),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(72)] }),
  });

  constructor() {
    afterNextRender(() => this.pageTitle().nativeElement.focus());
    void this.load();
  }

  protected togglePasswordVisibility(field: 'create' | 'reset'): void {
    const visibility = field === 'create' ? this.showCreatePassword : this.showResetPassword;
    visibility.update((visible) => !visible);
  }

  protected async load(): Promise<void> {
    this.pending.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.http.get<{ eventi: Evento[]; prossimo: number }>('/lucisgest-api/eventi.php'));
      this.eventi.set(result.eventi);
      this.loaded.set(true);
      if (this.form.controls.gestore.pristine) {
        this.form.controls.gestore.setValue(`gestore${result.prossimo}`);
      }
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async create(): Promise<void> {
    if (this.pending() || this.form.invalid) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const values = this.form.getRawValue();
      const result = await firstValueFrom(this.http.post<{ id: number; gestore: string }>('/lucisgest-api/eventi.php', {
        action: 'create',
        ...values,
        gestore: this.form.controls.gestore.dirty ? values.gestore : '',
      }));
      this.form.reset();
      this.showCreatePassword.set(false);
      this.message.set(`Evento creato. Gestore: ${result.gestore}.`);
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async resetPassword(): Promise<void> {
    if (this.pending() || this.passwordForm.invalid) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/eventi.php', {
        action: 'password',
        ...this.passwordForm.getRawValue(),
      }));
      this.passwordForm.reset();
      this.showResetPassword.set(false);
      this.message.set('Password del gestore reimpostata.');
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async changeStatus(evento: Evento, change: MatSlideToggleChange): Promise<void> {
    if (this.pending()) {
      change.source.checked = evento.status === 'attivo';
      return;
    }
    const status = change.checked ? 'attivo' : 'onhold';
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/eventi.php', { action: 'status', id: evento.id, status }));
      this.eventi.update((events) => events.map((item) => item.id === evento.id ? { ...item, status } : item));
      this.message.set(`Stato di ${evento.nome}: ${status}.`);
    } catch (error) {
      change.source.checked = evento.status === 'attivo';
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected requestDelete(evento: Evento): void {
    if (this.pending() || evento.status !== 'onhold') return;
    this.error.set('');
    this.deleteTarget.set(evento);
    this.deleteConfirmed.set(false);
    afterNextRender(() => {
      const dialog = this.deleteDialog().nativeElement;
      if (!dialog.open && this.deleteTarget()?.id === evento.id) dialog.showModal();
    }, { injector: this.injector });
  }

  protected changeDeleteConfirmation(event: Event): void {
    const checkbox = event.target;
    if (checkbox instanceof HTMLInputElement) this.deleteConfirmed.set(checkbox.checked);
  }

  protected cancelDeleteDialog(event?: Event): void {
    event?.preventDefault();
    if (this.pending()) return;
    const dialog = this.deleteDialog().nativeElement;
    if (dialog.open) dialog.close();
    else this.deleteDialogClosed();
  }

  protected deleteDialogClosed(): void {
    this.deleteTarget.set(null);
    this.deleteConfirmed.set(false);
  }

  protected async deleteEvent(): Promise<void> {
    const evento = this.deleteTarget();
    if (this.pending() || !evento || evento.status !== 'onhold' || !this.deleteConfirmed()) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/eventi.php', { action: 'delete', id: evento.id }));
      this.passwordForm.reset();
      this.showResetPassword.set(false);
      this.message.set(`Evento ${evento.nome} eliminato.`);
      this.pending.set(false);
      this.cancelDeleteDialog();
      await this.load();
    } catch (error) {
      this.pending.set(false);
      this.cancelDeleteDialog();
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  private showError(error: unknown): void {
    if (error instanceof HttpErrorResponse && [400, 404, 409].includes(error.status)
      && typeof error.error?.error === 'string') {
      this.error.set(error.error.error);
    } else if (error instanceof HttpErrorResponse && error.status === 403) {
      this.error.set('Operazione riservata agli amministratori.');
    } else {
      this.error.set('Operazione non disponibile. Verifica la sessione e riprova.');
    }
  }
}

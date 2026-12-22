import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

interface Evento {
  id: number;
  nome: string;
  status: 'attivo' | 'onhold';
  gestore: string;
}

@Component({
  selector: 'app-creaevento',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, MatSlideToggleModule, RouterLink],
  templateUrl: './creaevento.html',
  styleUrl: './creaevento.css',
})
export class Creaevento {
  private readonly http = inject(HttpClient);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  protected readonly eventi = signal<Evento[]>([]);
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

  private showError(error: unknown): void {
    if (error instanceof HttpErrorResponse && (error.status === 400 || error.status === 409)
      && typeof error.error?.error === 'string') {
      this.error.set(error.error.error);
    } else if (error instanceof HttpErrorResponse && error.status === 403) {
      this.error.set('Operazione riservata agli amministratori.');
    } else {
      this.error.set('Operazione non disponibile. Verifica la sessione e riprova.');
    }
  }
}

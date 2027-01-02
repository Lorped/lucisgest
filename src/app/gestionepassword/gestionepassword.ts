import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';

interface Evento {
  id: number;
  nome: string;
}

interface Scheda {
  id: string;
  nome_personaggio: string;
  userid: string;
}

interface PasswordGenerata {
  userid: string;
  password: string;
}

@Component({
  selector: 'app-gestionepassword',
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule,
    MatInputModule, MatSelectModule, MatTableModule],
  templateUrl: './gestionepassword.html',
  styleUrl: './gestionepassword.css',
})
export class Gestionepassword {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  protected readonly isAdmin = computed(() => this.auth.user()?.ruolo === 'amministratore');
  protected readonly eventi = signal<Evento[]>([]);
  protected readonly eventsLoaded = signal(false);
  protected readonly selectedEventId = signal<number | null>(null);
  protected readonly evento = signal('');
  protected readonly schede = signal<Scheda[]>([]);
  protected readonly selectedCharacter = signal<Scheda | null>(null);
  protected readonly generated = signal<PasswordGenerata[]>([]);
  protected readonly columns = ['userid', 'password'];
  protected readonly loaded = signal(false);
  protected readonly pending = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly form = new FormGroup({
    id: new FormControl<string | null>(null, Validators.required),
    password: new FormControl('', { nonNullable: true, validators: [
      Validators.required,
      (control) => new TextEncoder().encode(control.value).length <= 72 && !control.value.includes('\0')
        ? null : { invalidPassword: true },
    ] }),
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
    if (this.pending() || (id !== null && !this.eventi().some((evento) => evento.id === id))) return;
    this.selectedEventId.set(id);
    this.evento.set('');
    this.schede.set([]);
    this.selectedCharacter.set(null);
    this.generated.set([]);
    this.form.reset();
    this.showPassword.set(false);
    this.loaded.set(false);
    this.error.set('');
    this.message.set('');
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
      const response = await firstValueFrom(this.http.get<{ evento: string; schede: Scheda[] }>(
        '/lucisgest-api/password.php', { params: this.isAdmin() && id !== null ? { id_evento: id } : {} },
      ));
      this.evento.set(response.evento);
      this.schede.set(response.schede);
      this.loaded.set(true);
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected selectCharacter(event: MatSelectChange): void {
    this.selectedCharacter.set(this.schede().find((scheda) => scheda.id === event.value) ?? null);
    this.form.controls.password.reset();
    this.showPassword.set(false);
    this.error.set('');
    this.message.set('');
  }

  protected async resetPassword(): Promise<void> {
    if (this.pending() || !this.loaded() || this.form.invalid || !this.selectedCharacter()) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    this.generated.set([]);
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/password.php', {
        action: 'single', ...this.eventSelection(), ...this.form.getRawValue(),
      }));
      this.form.controls.password.reset();
      this.showPassword.set(false);
      this.message.set('Password del personaggio reimpostata.');
    } catch (error) {
      this.showWriteError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async resetAll(): Promise<void> {
    if (this.pending() || !this.loaded() || this.schede().length === 0 || !window.confirm(
      `Reimpostare tutte le password dell'evento "${this.evento()}"? Le password attuali non funzioneranno più.`,
    )) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    this.generated.set([]);
    try {
      const response = await firstValueFrom(this.http.post<{ passwords: PasswordGenerata[] }>(
        '/lucisgest-api/password.php', { action: 'all', ...this.eventSelection() },
      ));
      this.generated.set(response.passwords);
      this.form.controls.password.reset();
      this.showPassword.set(false);
      this.message.set('Password reimpostate. Conserva le credenziali: non saranno più visibili dopo aver lasciato la pagina.');
    } catch (error) {
      this.showWriteError(error);
    } finally {
      this.pending.set(false);
    }
  }

  private eventSelection(): { id_evento: number | null } | Record<string, never> {
    return this.isAdmin() ? { id_evento: this.selectedEventId() } : {};
  }

  private showError(error: unknown): void {
    if (error instanceof HttpErrorResponse && [400, 403, 404, 503].includes(error.status)
      && typeof error.error?.error === 'string') {
      this.error.set(error.error.error);
    } else {
      this.error.set('Operazione non disponibile. Verifica la sessione e riprova.');
    }
  }

  private showWriteError(error: unknown): void {
    if (!(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500) {
      this.error.set('Impossibile confermare il reset: le password potrebbero essere già state modificate. Verifica prima di riprovare.');
      return;
    }
    this.showError(error);
  }
}

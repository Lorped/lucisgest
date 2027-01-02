import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom, forkJoin } from 'rxjs';
import { AuthService } from '../auth.service';
import { Campo, Scheda, TabellaUtenti } from '../tabella-utenti/tabella-utenti';

interface Evento {
  id: number;
  nome: string;
}

interface Messaggio {
  id: string;
  ora: string;
  mittente: string;
  destinatario: string;
  testo: string;
}

@Component({
  selector: 'app-gestionemessaggi',
  imports: [ReactiveFormsModule, TabellaUtenti, MatButtonModule, MatCardModule, MatExpansionModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatTableModule],
  templateUrl: './gestionemessaggi.html',
  styleUrl: './gestionemessaggi.css',
})
export class Gestionemessaggi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  protected readonly isAdmin = computed(() => this.auth.user()?.ruolo === 'amministratore');
  protected readonly eventi = signal<Evento[]>([]);
  protected readonly eventsLoaded = signal(false);
  protected readonly selectedEventId = signal<number | null>(null);
  protected readonly evento = signal('');
  protected readonly campi = signal<Campo[]>([]);
  protected readonly schede = signal<Scheda[]>([]);
  protected readonly selectedIds = signal<Set<string>>(new Set());
  protected readonly messaggi = signal<Messaggio[]>([]);
  protected readonly columns = ['ora', 'mittente', 'destinatario', 'testo'];
  protected readonly testo = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(2048), (control) => control.value.trim() ? null : { blank: true }],
  });
  protected readonly form = new FormGroup({ testo: this.testo });
  protected readonly pending = signal(false);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');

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
    this.campi.set([]);
    this.schede.set([]);
    this.selectedIds.set(new Set());
    this.messaggi.set([]);
    this.testo.reset();
    this.message.set('');
    this.error.set('');
    this.loaded.set(false);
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
    const params: Record<string, number> = this.isAdmin() && id !== null ? { id_evento: id } : {};
    try {
      const response = await firstValueFrom(forkJoin({
        utenti: this.http.get<{ evento: string; campi: Campo[]; schede: Scheda[] }>('/lucisgest-api/utenti.php', { params }),
        messaggi: this.http.get<{ messaggi: Messaggio[] }>('/lucisgest-api/messaggi.php', { params }),
      }));
      this.evento.set(response.utenti.evento);
      this.campi.set(response.utenti.campi);
      this.schede.set(response.utenti.schede);
      this.selectedIds.update((ids) => new Set(response.utenti.schede.filter((scheda) => ids.has(scheda.id)).map((scheda) => scheda.id)));
      this.messaggi.set(response.messaggi.messaggi);
      this.loaded.set(true);
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async send(): Promise<void> {
    if (this.pending() || this.selectedIds().size === 0) return;
    if (this.testo.invalid) {
      this.testo.markAsTouched();
      return;
    }
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    let failedNotifications: number;
    try {
      const response = await firstValueFrom(this.http.post<{ notifiche_fallite: number }>('/lucisgest-api/messaggi.php', {
        ...(this.isAdmin() ? { id_evento: this.selectedEventId() } : {}),
        ids: [...this.selectedIds()],
        testo: this.testo.value.trim(),
      }));
      failedNotifications = response.notifiche_fallite;
    } catch (error) {
      this.showError(error);
      this.pending.set(false);
      return;
    }
    this.testo.reset();
    this.selectedIds.set(new Set());
    this.message.set(failedNotifications > 0
      ? 'Messaggio salvato, ma alcune notifiche push non sono state inviate.'
      : 'Messaggio inviato.');
    try {
      const id = this.selectedEventId();
      const params: Record<string, number> = this.isAdmin() && id !== null ? { id_evento: id } : {};
      const response = await firstValueFrom(this.http.get<{ messaggi: Messaggio[] }>('/lucisgest-api/messaggi.php', { params }));
      this.messaggi.set(response.messaggi);
    } catch {
      this.error.set('Messaggio inviato, ma impossibile aggiornare l’elenco. Ricarica i dati.');
    } finally {
      this.pending.set(false);
    }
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

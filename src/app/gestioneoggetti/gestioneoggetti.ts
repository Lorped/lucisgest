import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';
import { OpzioneOggetto, valoreOpzione } from '../opzione-oggetto';

interface Evento {
  id: number;
  nome: string;
}

interface Frammento {
  id: number;
  nome: string;
  completamento: string;
  membri: { id: number; nome: string }[];
}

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
  opzioni: OpzioneOggetto[];
  frammento: Frammento | null;
}

@Component({
  selector: 'app-gestioneoggetti',
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './gestioneoggetti.html',
  styleUrl: './gestioneoggetti.css',
})
export class Gestioneoggetti {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  protected readonly isAdmin = computed(() => this.auth.user()?.ruolo === 'amministratore');
  protected readonly eventi = signal<Evento[]>([]);
  protected readonly eventsLoaded = signal(false);
  protected readonly selectedEventId = signal<number | null>(null);
  protected readonly evento = signal('');
  protected readonly oggetti = signal<Oggetto[]>([]);
  protected readonly valoreOpzione = valoreOpzione;
  protected readonly loaded = signal(false);
  protected readonly pending = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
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
  private readonly formValues = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly hasObjectDraft = computed(() => {
    const values = this.formValues();
    return !!(values.nome || values.descrizione);
  });
  protected readonly hasChanges = computed(() => this.hasObjectDraft());

  constructor() {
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
      const requestedId = this.route.snapshot.queryParamMap.get('id_evento');
      if (requestedId !== null && this.selectedEventId() === null) {
        const id = Number(requestedId);
        if (/^[1-9]\d*$/.test(requestedId) && response.eventi.some((item) => Number(item.id) === id)) {
          this.selectedEventId.set(id);
          await this.load();
        } else {
          this.error.set('Evento non valido.');
        }
      }
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected changeEvent(event: MatSelectChange): void {
    const id: number | null = event.value;
    if (this.pending() || this.hasChanges()) return;
    if (id !== null && !this.eventi().some((item) => item.id === id)) {
      this.error.set('Evento non valido.');
      return;
    }
    this.selectedEventId.set(id);
    this.evento.set('');
    this.oggetti.set([]);
    this.loaded.set(false);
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
      const response = await firstValueFrom(this.http.get<{ evento: string; oggetti: Oggetto[] }>(
        '/lucisgest-api/oggetti.php', { params: this.isAdmin() && id !== null ? { id_evento: id } : {} },
      ));
      this.evento.set(response.evento);
      this.oggetti.set(response.oggetti.map((oggetto) => ({ ...oggetto, frammento: oggetto.frammento ?? null })));
      this.loaded.set(true);
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected async create(): Promise<void> {
    if (this.pending() || !this.loaded() || this.form.invalid) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    const values = this.form.getRawValue();
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        ...this.eventSelection(), nome: values.nome.trim(), descrizione: values.descrizione.trim(),
      }));
      this.form.reset();
      this.message.set('Oggetto creato.');
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  protected cancelCreate(): void {
    this.form.reset();
    this.focusAfterRender('nome');
  }

  protected manage(oggetto: Oggetto): void {
    if (this.pending() || this.hasChanges()) return;
    void this.router.navigate(['/modificaoggetto', oggetto.id], {
      queryParams: this.isAdmin() ? { id_evento: this.selectedEventId() } : {},
    });
  }

  protected async remove(oggetto: Oggetto): Promise<void> {
    if (this.pending() || !window.confirm(
      `Eliminare l'oggetto "${oggetto.nome}"? Saranno eliminate anche le eventuali opzioni associate.`,
    )) return;
    this.pending.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/oggetti.php', {
        action: 'delete', id: oggetto.id, ...this.eventSelection(),
      }));
      this.message.set('Oggetto eliminato.');
      await this.load();
      this.focusAfterRender('objects-title');
    } catch (error) {
      this.showError(error);
    } finally {
      this.pending.set(false);
    }
  }

  private eventSelection(): { id_evento: number | null } | Record<string, never> {
    return this.isAdmin() ? { id_evento: this.selectedEventId() } : {};
  }

  private focusAfterRender(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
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

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent, MatCardTitle } from '@angular/material/card';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect, MatSelectChange } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';

interface Evento {
  id: number;
  nome: string;
}

interface Oggetto {
  id: number;
  nome: string;
}

interface RigaPrestampa extends Oggetto {
  selezionato: boolean;
  quantita: number | null;
}

@Component({
  selector: 'app-prestampa',
  imports: [
    RouterLink, MatButton, MatCard, MatCardContent, MatCardTitle, MatCheckbox,
    MatFormField, MatLabel, MatInput, MatOption, MatSelect,
  ],
  templateUrl: './prestampa.html',
  styleUrl: './prestampa.css',
})
export class Prestampa {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  protected readonly isAdmin = computed(() => this.auth.user()?.ruolo === 'amministratore');
  protected readonly eventi = signal<Evento[]>([]);
  protected readonly eventiCaricati = signal(false);
  protected readonly eventoSelezionato = signal<number | null>(null);
  protected readonly evento = signal('');
  protected readonly righe = signal<RigaPrestampa[]>([]);
  protected readonly caricamento = signal(false);
  protected readonly caricati = signal(false);
  protected readonly errore = signal('');
  protected readonly selezionati = computed(() => this.righe().filter((riga) => riga.selezionato));
  protected readonly tuttiSelezionati = computed(() =>
    this.righe().length > 0 && this.selezionati().length === this.righe().length,
  );
  protected readonly validi = computed(() =>
    this.selezionati().length > 0 && this.selezionati().every((riga) =>
      riga.quantita !== null && Number.isInteger(riga.quantita) && riga.quantita >= 1 && riga.quantita <= 10,
    ),
  );
  protected readonly datiStampa = computed(() => JSON.stringify(
    this.selezionati().map((riga) => ({ id_oggetto: riga.id, quantita: riga.quantita })),
  ));

  constructor() {
    afterNextRender(() => this.pageTitle().nativeElement.focus());
    if (this.isAdmin()) void this.caricaEventi();
    else void this.caricaOggetti();
  }

  protected async caricaEventi(): Promise<void> {
    this.caricamento.set(true);
    this.errore.set('');
    try {
      const response = await firstValueFrom(this.http.get<{ eventi: Evento[] }>('/lucisgest-api/eventi.php'));
      this.eventi.set(response.eventi.map((evento) => ({ ...evento, id: Number(evento.id) })));
      this.eventiCaricati.set(true);
    } catch (error) {
      this.mostraErrore(error);
    } finally {
      this.caricamento.set(false);
    }
  }

  protected cambiaEvento(change: MatSelectChange): void {
    const id = Number(change.value);
    if (!this.eventi().some((evento) => Number(evento.id) === id)) {
      this.errore.set('Evento non valido.');
      return;
    }
    this.eventoSelezionato.set(id);
    this.evento.set('');
    this.righe.set([]);
    this.caricati.set(false);
    void this.caricaOggetti();
  }

  protected async caricaOggetti(): Promise<void> {
    const id = this.eventoSelezionato();
    if (this.isAdmin() && id === null) return;
    this.caricamento.set(true);
    this.errore.set('');
    try {
      const response = await firstValueFrom(this.http.get<{ evento: string; oggetti: Oggetto[] }>(
        '/lucisgest-api/oggetti.php', { params: this.isAdmin() && id !== null ? { id_evento: id } : {} },
      ));
      this.evento.set(response.evento);
      this.righe.set(response.oggetti.map((oggetto) => ({
        id: oggetto.id, nome: oggetto.nome, selezionato: false, quantita: 1,
      })));
      this.caricati.set(true);
    } catch (error) {
      this.mostraErrore(error);
    } finally {
      this.caricamento.set(false);
    }
  }

  protected selezionaTutti(selezionato: boolean): void {
    this.righe.update((righe) => righe.map((riga) => ({ ...riga, selezionato })));
  }

  protected seleziona(id: number, selezionato: boolean): void {
    this.righe.update((righe) => righe.map((riga) => riga.id === id ? { ...riga, selezionato } : riga));
  }

  protected cambiaQuantita(id: number, input: HTMLInputElement): void {
    const quantita = input.value === '' ? null : input.valueAsNumber;
    this.righe.update((righe) => righe.map((riga) => riga.id === id ? { ...riga, quantita } : riga));
  }

  private mostraErrore(error: unknown): void {
    if (error instanceof HttpErrorResponse && [400, 403, 404, 409, 503].includes(error.status)
      && typeof error.error?.error === 'string') {
      this.errore.set(error.error.error);
    } else {
      this.errore.set('Operazione non disponibile. Verifica la sessione e riprova.');
    }
  }
}

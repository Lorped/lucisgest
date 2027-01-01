import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface AuthUser {
  id: number;
  userid: string;
  ruolo: 'amministratore' | 'gestore';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  readonly user = signal<AuthUser | null>(null);
  readonly isLoggedIn = computed(() => this.user() !== null);
  readonly error = signal('');

  async restoreSession(): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.http.get<{ user: AuthUser }>('/lucisgest-api/auth.php'));
      this.user.set(response.user);
      this.error.set('');
      return true;
    } catch (error) {
      this.user.set(null);
      this.error.set(error instanceof HttpErrorResponse && error.status === 401
        ? ''
        : 'Impossibile verificare la sessione. Riprova più tardi.');
      return false;
    }
  }

  async login(userid: string, password: string): Promise<boolean> {
    this.error.set('');
    try {
      const response = await firstValueFrom(
        this.http.post<{ user: AuthUser }>('/lucisgest-api/auth.php', { userid, password }),
      );
      this.user.set(response.user);
      return true;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.error.set('Utente o password non validi.');
      } else if (error instanceof HttpErrorResponse && error.status === 403
        && error.error?.code === 'EVENTO_ONHOLD') {
        this.error.set("L'evento associato è in sospeso (on hold). Accesso non consentito.");
      } else {
        this.error.set('Accesso non disponibile. Riprova più tardi.');
      }
      return false;
    }
  }

  async logout(): Promise<boolean> {
    this.error.set('');
    try {
      await firstValueFrom(this.http.post('/lucisgest-api/auth.php?action=logout', {}));
      this.user.set(null);
      return true;
    } catch {
      this.error.set('Impossibile uscire. Riprova.');
      return false;
    }
  }
}

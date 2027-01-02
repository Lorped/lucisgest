import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatListModule } from '@angular/material/list';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-gestione',
  imports: [RouterLink, MatCardModule, MatListModule],
  templateUrl: './gestione.html',
  styleUrl: './gestione.css',
})
export class Gestione {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly pending = signal(false);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');

  constructor() {
    afterNextRender(() => this.pageTitle().nativeElement.focus());
  }

  protected async logout(): Promise<void> {
    if (this.pending()) return;
    this.pending.set(true);
    try {
      if (await this.auth.logout()) await this.router.navigateByUrl('/login');
    } finally {
      this.pending.set(false);
    }
  }
}

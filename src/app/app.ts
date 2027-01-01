import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet, Router } from '@angular/router';
import { MatButtonModule, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatNavList, MatListItem } from '@angular/material/list';
import { MatDrawer, MatDrawerContainer, MatDrawerContent } from '@angular/material/sidenav';
import { MatToolbar } from '@angular/material/toolbar';
import { AuthService } from './auth.service';

@Component({
  imports: [RouterLink, RouterOutlet, MatButtonModule, MatIconButton, MatIcon, MatNavList, MatListItem, MatDrawer, MatDrawerContainer, MatDrawerContent, MatToolbar],
  selector: 'app-root',
  styleUrls: ['./app.css'],
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);
  title = 'LUCISGEST';
  private readonly router = inject(Router);
  protected readonly pending = signal(false);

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

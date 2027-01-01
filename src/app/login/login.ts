import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, MatButtonModule, MatCard, MatCardContent, MatFormFieldModule, MatIconModule, MatInputModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly pending = signal(false);
  private readonly pageTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('pageTitle');
  protected readonly form = new FormGroup({
    userid: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  constructor() {
    afterNextRender(() => this.pageTitle().nativeElement.focus());
  }

  protected hide = true;

  togglePasswordVisibility(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.hide = !this.hide;
  }

  
  

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.pending()) return;
    this.pending.set(true);
    try {
      const { userid, password } = this.form.getRawValue();
      if (await this.auth.login(userid, password)) {
        this.form.controls.password.reset();
        await this.router.navigateByUrl('/gestione');
      }
    } finally {
      this.pending.set(false);
    }
  }
}

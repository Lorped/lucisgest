import { TestBed } from '@angular/core/testing';
import { appConfig } from '../app.config';
import { Login } from './login';

describe('Login', () => {
  it('mostra e nasconde la password aggiornando lo stato accessibile', async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: appConfig.providers,
    }).compileComponents();
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('#password');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button[mat-icon-button]');
    expect(button.classList.contains('mat-mdc-icon-button')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Mostra password');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(input.type).toBe('password');

    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-pressed')).toBe('true');

    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('password');
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });
});

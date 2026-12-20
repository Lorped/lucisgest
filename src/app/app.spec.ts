import { TestBed } from '@angular/core/testing';
import { MatIcon } from '@angular/material/icon';
import { App } from './app';
import { appConfig } from './app.config';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    })
      .compileComponents();
  });

  describe('Icone applicazione', () => {
    it('usa Material Symbols Outlined per le icone senza font esplicito', () => {
      TestBed.configureTestingModule({ imports: [MatIcon], providers: appConfig.providers });
      const fixture = TestBed.createComponent(MatIcon);
      fixture.detectChanges();

      expect(fixture.nativeElement.classList.contains('material-symbols-outlined')).toBe(true);
    });
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

});

import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';

import { AppComponent } from './app.component';
import { AgeGateService } from './core/age-gate/age-gate.service';
import { LanguageService } from './core/services/language.service';

describe('AppComponent', () => {
  const pending = signal(false);
  let languageService: jasmine.SpyObj<LanguageService>;

  beforeEach(async () => {
    pending.set(false);
    languageService = jasmine.createSpyObj('LanguageService', ['init']);
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [TranslateModule.forRoot()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: LanguageService, useValue: languageService },
        { provide: AgeGateService, useValue: { pending } },
      ],
    }).compileComponents();
  });

  it('should create the app and start the language service', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect(languageService.init).toHaveBeenCalled();
  });

  it('makes the page inert only while the age check is open', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const outlet: HTMLElement = fixture.nativeElement.querySelector('ion-router-outlet');
    expect(outlet.hasAttribute('inert')).toBeFalse();

    pending.set(true);
    fixture.detectChanges();
    expect(outlet.hasAttribute('inert')).toBeTrue();

    pending.set(false);
    fixture.detectChanges();
    expect(outlet.hasAttribute('inert')).toBeFalse();
  });
});

import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';

import { AppComponent } from './app.component';
import { AgeGateService } from './core/age-gate/age-gate.service';
import { SearchPanelService } from './core/search-panel/search-panel.service';
import { LanguageService } from './core/services/language.service';

describe('AppComponent', () => {
  const pending = signal(false);
  const searchOpen = signal(false);
  let languageService: jasmine.SpyObj<LanguageService>;

  beforeEach(async () => {
    pending.set(false);
    searchOpen.set(false);
    languageService = jasmine.createSpyObj('LanguageService', ['init']);
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [TranslateModule.forRoot()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: LanguageService, useValue: languageService },
        { provide: AgeGateService, useValue: { pending } },
        { provide: SearchPanelService, useValue: { isOpen: searchOpen } },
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

  it('makes the page inert while the search panel is open', () => {
    spyOn(AppComponent.prototype as any, 'loadSearchPanel').and.returnValue(new Promise(() => undefined));
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const outlet: HTMLElement = fixture.nativeElement.querySelector('ion-router-outlet');
    searchOpen.set(true);
    fixture.detectChanges();
    expect(outlet.hasAttribute('inert')).toBeTrue();
    searchOpen.set(false);
    fixture.detectChanges();
    expect(outlet.hasAttribute('inert')).toBeFalse();
  });

  it('downloads the search panel only the first time it opens', async () => {
    const element = document.createElement('app-search-panel');
    const load = spyOn(AppComponent.prototype as any, 'loadSearchPanel')
      .and.resolveTo({ location: { nativeElement: element } });
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(load).not.toHaveBeenCalled();

    searchOpen.set(true);
    fixture.detectChanges();
    searchOpen.set(false);
    fixture.detectChanges();
    searchOpen.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(load).toHaveBeenCalledTimes(1);

    // The panel itself is inert while the age check is open.
    pending.set(true);
    fixture.detectChanges();
    expect(element.hasAttribute('inert')).toBeTrue();
  });
});

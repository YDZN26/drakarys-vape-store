import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';

import { AppComponent } from './app.component';
import { AgeGateService } from './core/age-gate/age-gate.service';
import { CatalogLiveService } from './core/live/catalog-live.service';
import { SearchPanelService } from './core/search-panel/search-panel.service';
import { LanguageService } from './core/services/language.service';

describe('AppComponent', () => {
  const pending = signal(false);
  const searchOpen = signal(false);
  let languageService: jasmine.SpyObj<LanguageService>;
  let live: jasmine.SpyObj<CatalogLiveService>;

  beforeEach(async () => {
    pending.set(false);
    searchOpen.set(false);
    languageService = jasmine.createSpyObj('LanguageService', ['init']);
    live = jasmine.createSpyObj('CatalogLiveService', ['start']);
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [TranslateModule.forRoot()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: LanguageService, useValue: languageService },
        { provide: CatalogLiveService, useValue: live },
        { provide: AgeGateService, useValue: { pending } },
        { provide: SearchPanelService, useValue: { isOpen: searchOpen, close: () => searchOpen.set(false) } },
      ],
    }).compileComponents();
  });

  it('should create the app and start the language service', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect(languageService.init).toHaveBeenCalled();
  });

  it('starts the live updates only after the first page is drawn (spec 09, 9.85)', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(live.start).not.toHaveBeenCalled();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve));
    expect(live.start).toHaveBeenCalledTimes(1);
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

  describe('if the search panel cannot be downloaded (no connection)', () => {
    const notice = (fixture: { nativeElement: HTMLElement }) =>
      fixture.nativeElement.querySelector('.search-notice') as HTMLElement | null;
    const retryButton = (fixture: { nativeElement: HTMLElement }) =>
      fixture.nativeElement.querySelector('.search-notice .dk-btn') as HTMLButtonElement | null;

    it('the magnifier shows a notice with "Reintentar", which works once the connection is back', async () => {
      const element = document.createElement('app-search-panel');
      const load = spyOn(AppComponent.prototype as any, 'loadSearchPanel').and.returnValues(
        Promise.reject(new Error('ChunkLoadError')),
        Promise.resolve({ location: { nativeElement: element } }),
      );
      // Which element received focus() (document.activeElement depends on the test window having focus).
      const focus = spyOn(HTMLElement.prototype, 'focus').and.callThrough();
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();

      searchOpen.set(true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(notice(fixture)?.querySelector('[role="alert"]')).not.toBeNull();
      expect(retryButton(fixture)?.textContent).toContain('search.retry');
      expect(focus.calls.mostRecent().object as unknown).toBe(retryButton(fixture));
      // The page behind stays inert, as with the panel.
      expect(fixture.nativeElement.querySelector('ion-router-outlet').hasAttribute('inert')).toBeTrue();

      retryButton(fixture)!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(load).toHaveBeenCalledTimes(2);
      expect(notice(fixture)).toBeNull();
      expect(fixture.componentInstance.searchLoad()).toBe('ready');
    });

    it('closing the notice and pressing the magnifier again tries the download again', async () => {
      const element = document.createElement('app-search-panel');
      const load = spyOn(AppComponent.prototype as any, 'loadSearchPanel').and.returnValues(
        Promise.reject(new Error('ChunkLoadError')),
        Promise.resolve({ location: { nativeElement: element } }),
      );
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();
      searchOpen.set(true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(retryButton(fixture)).not.toBeNull();

      // Escape closes the notice like the panel.
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(searchOpen()).toBeFalse();
      expect(notice(fixture)).toBeNull();

      searchOpen.set(true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(load).toHaveBeenCalledTimes(2);
      expect(notice(fixture)).toBeNull();
    });
  });
});

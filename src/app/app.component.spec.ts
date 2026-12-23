import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DefaultUrlSerializer, Router } from '@angular/router';
import { ModalController, Platform } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { AppComponent } from './app.component';
import { AgeVerificationService } from './core/age-gate/age-verification.service';
import { LanguageService } from './core/services/language.service';
import { WindowRef } from './core/window/window-ref.service';

describe('AppComponent', () => {
  let modalCtrl: jasmine.SpyObj<ModalController>;
  let ageService: jasmine.SpyObj<AgeVerificationService>;
  let router: { url: string; parseUrl: (url: string) => unknown; navigateByUrl: jasmine.Spy };
  let dismissData: { confirmed?: boolean } | undefined;

  beforeEach(async () => {
    dismissData = { confirmed: true };
    const modal = {
      present: jasmine.createSpy('present').and.resolveTo(),
      onDidDismiss: jasmine.createSpy('onDidDismiss').and.callFake(() => Promise.resolve({ data: dismissData })),
    };
    modalCtrl = jasmine.createSpyObj('ModalController', ['create', 'dismiss']);
    modalCtrl.create.and.resolveTo(modal as any);
    ageService = jasmine.createSpyObj('AgeVerificationService', ['isVerified']);
    ageService.isVerified.and.returnValue(false);

    const serializer = new DefaultUrlSerializer();
    router = {
      url: '/home',
      parseUrl: url => serializer.parse(url),
      navigateByUrl: jasmine.createSpy('navigateByUrl').and.resolveTo(true),
    };

    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [TranslateModule.forRoot()],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: ModalController, useValue: modalCtrl },
        { provide: Platform, useValue: { ready: () => Promise.resolve('dom') } },
        { provide: AgeVerificationService, useValue: ageService },
        { provide: LanguageService, useValue: jasmine.createSpyObj('LanguageService', ['init']) },
        { provide: Router, useValue: router },
        { provide: WindowRef, useValue: { nativeWindow: { location: { origin: 'https://drakarysvapestore.com' } } } },
      ],
    }).compileComponents();
  });

  const init = () => TestBed.createComponent(AppComponent).componentInstance.ngOnInit();

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('after confirming, opens the link the visitor requested, with its params', async () => {
    router.url = '/home?returnUrl=' + encodeURIComponent('/catalog?categoryId=2&search=uva');
    await init();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/catalog?categoryId=2&search=uva', { replaceUrl: true });
  });

  it('after confirming without a requested link, stays where it is', async () => {
    await init();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('rejects an external address in the requested link', async () => {
    router.url = '/home?returnUrl=' + encodeURIComponent('https://evil.example/product/617');
    await init();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('does not navigate when the modal closes without confirmation', async () => {
    router.url = '/home?returnUrl=' + encodeURIComponent('/product/617');
    dismissData = undefined;
    await init();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('does not ask again a visitor who already confirmed', async () => {
    ageService.isVerified.and.returnValue(true);
    await init();
    expect(modalCtrl.create).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});

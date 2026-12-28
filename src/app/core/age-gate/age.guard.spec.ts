import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ModalController, Platform } from '@ionic/angular';
import { routes as appRoutes } from '../../app-routing.module';
import { AgeVerificationService } from './age-verification.service';
import { AGE_GATE_OVERLAY, ageGuard } from './age.guard';
import { AgeGateService } from './age-gate.service';

@Component({ selector: 'app-home-stub', template: 'home page' })
class HomeStubComponent {}

@Component({ selector: 'app-product-stub', template: 'product page' })
class ProductStubComponent {}

@Component({ selector: 'app-catalog-stub', template: 'catalog page' })
class CatalogStubComponent {}

const testRoutes: Routes = [
  {
    path: '',
    canActivateChild: [ageGuard],
    children: [
      { path: 'home', data: { ageGate: AGE_GATE_OVERLAY }, component: HomeStubComponent },
      { path: 'product/:id', component: ProductStubComponent },
      { path: 'catalog', component: CatalogStubComponent },
      { path: '', redirectTo: 'home', pathMatch: 'full' },
    ],
  },
];

const flush = () => new Promise<void>(resolve => setTimeout(resolve));

describe('Age check over the requested page', () => {
  let verified: boolean;
  let modalCtrl: jasmine.SpyObj<ModalController>;
  let answer: () => void;

  /** Fake modal: stays open until `answer()` is called (the visitor taps "Sí"). */
  const setUp = async () => {
    modalCtrl = jasmine.createSpyObj('ModalController', ['create']);
    modalCtrl.create.and.callFake(async () => {
      let close!: () => void;
      const dismissed = new Promise<void>(resolve => (close = resolve));
      answer = () => {
        verified = true;
        close();
      };
      return { present: () => Promise.resolve(), onDidDismiss: () => dismissed } as any;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter(testRoutes),
        provideLocationMocks(),
        { provide: ModalController, useValue: modalCtrl },
        { provide: Platform, useValue: { ready: () => Promise.resolve('dom') } },
        { provide: AgeVerificationService, useValue: { isVerified: () => verified } },
      ],
    });
    return RouterTestingHarness.create();
  };

  beforeEach(() => {
    verified = false;
  });

  it('lets a visitor who already confirmed through, without a modal', async () => {
    verified = true;
    const harness = await setUp();
    await harness.navigateByUrl('/product/617?x=1');
    expect(TestBed.inject(Location).path()).toBe('/product/617?x=1');
    expect(harness.routeNativeElement?.textContent).toContain('product page');
    expect(modalCtrl.create).not.toHaveBeenCalled();
  });

  it('keeps the requested link with its params and opens it after confirming', async () => {
    const harness = await setUp();
    const router = TestBed.inject(Router);

    const navigation = router.navigateByUrl('/catalog?categoryId=2&search=uva');
    await flush();
    // Waiting: the page is not created yet and there is exactly one modal.
    expect(harness.routeNativeElement?.textContent ?? '').not.toContain('catalog page');
    expect(modalCtrl.create).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(AgeGateService).pending()).toBeTrue();

    answer();
    expect(await navigation).toBeTrue();
    harness.detectChanges();
    expect(TestBed.inject(Location).path()).toBe('/catalog?categoryId=2&search=uva');
    expect(harness.routeNativeElement?.textContent).toContain('catalog page');
    expect(TestBed.inject(AgeGateService).pending()).toBeFalse();
  });

  it('creates home behind the check, marks it pending (inert) until confirming', async () => {
    const harness = await setUp();
    await harness.navigateByUrl('/home');
    expect(harness.routeNativeElement?.textContent).toContain('home page');
    expect(modalCtrl.create).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(AgeGateService).pending()).toBeTrue();

    answer();
    await flush();
    expect(TestBed.inject(AgeGateService).pending()).toBeFalse();
  });

  it('shows only one modal when another navigation starts while waiting', async () => {
    await setUp();
    const router = TestBed.inject(Router);

    const first = router.navigateByUrl('/product/1');
    await flush();
    const second = router.navigateByUrl('/product/617?x=1');
    await flush();
    expect(modalCtrl.create).toHaveBeenCalledTimes(1);

    answer();
    expect(await first).toBeFalse(); // superseded by the second navigation
    expect(await second).toBeTrue();
    expect(TestBed.inject(Location).path()).toBe('/product/617?x=1');
  });

  it('pressing back while waiting keeps a single modal and lands on the previous page', async () => {
    const harness = await setUp();
    const router = TestBed.inject(Router);
    const location = TestBed.inject(Location);

    // Like the real app: the router listens to the browser's back button after the
    // initial navigation ("/" → "/home", created behind the check).
    router.initialNavigation();
    await flush();
    await harness.navigateByUrl('/home?from=banner');
    const waiting = router.navigateByUrl('/product/617');
    await flush();
    expect(location.path()).toBe('/home?from=banner'); // the URL only changes after confirming

    location.back(); // browser back while the check is open
    await flush();
    expect(await waiting).toBeFalse(); // the back navigation replaces the waiting one
    expect(modalCtrl.create).toHaveBeenCalledTimes(1);

    answer();
    await flush();
    harness.detectChanges();
    expect(location.path()).toBe('/home');
    expect(harness.routeNativeElement?.textContent).toContain('home page');
    expect(modalCtrl.create).toHaveBeenCalledTimes(1);
  });

  it('after reloading, asks again only if the visitor had not confirmed', async () => {
    // First load: not confirmed yet → one modal.
    await setUp();
    void TestBed.inject(Router).navigateByUrl('/product/617');
    await flush();
    expect(modalCtrl.create).toHaveBeenCalledTimes(1);

    // Reload before answering: a fresh app asks again, once.
    TestBed.resetTestingModule();
    const reloaded = await setUp();
    void TestBed.inject(Router).navigateByUrl('/product/617');
    await flush();
    expect(modalCtrl.create).toHaveBeenCalledTimes(1);
    answer();
    await flush();

    // Reload after confirming: no modal, the page opens directly.
    TestBed.resetTestingModule();
    const again = await setUp();
    await again.navigateByUrl('/product/617');
    expect(modalCtrl.create).not.toHaveBeenCalled();
    expect(again.routeNativeElement?.textContent).toContain('product page');
    expect(reloaded).toBeTruthy();
  });

  it('every page of the app is under the age check', () => {
    const [parent] = appRoutes;
    expect(appRoutes.length).toBe(1);
    expect(parent.canActivateChild).toContain(ageGuard);
    const home = parent.children?.find(r => r.path === 'home');
    expect(home?.data?.['ageGate']).toBe(AGE_GATE_OVERLAY);
    const waiting = parent.children?.filter(r => r.loadChildren && r.path !== 'home') ?? [];
    expect(waiting.every(r => !r.data?.['ageGate'])).toBeTrue();
  });
});

import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { ActivatedRoute, Route, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { pageRoutes } from './app-routing.module';

/** Shows which route matched, instead of loading the real (heavy) pages. */
@Component({ selector: 'app-route-probe', template: '{{ name }}' })
class RouteProbeComponent {
  readonly name: string = inject(ActivatedRoute).snapshot.data['probe'];
}

// Same paths, redirects and order as the app, with each page replaced by the probe.
const probeRoutes: Routes = pageRoutes.map((route): Route => {
  if (route.redirectTo !== undefined) return route;
  const { loadChildren: _children, loadComponent: _component, ...rest } = route;
  const name = `page:${route.path}`;
  return { ...rest, component: RouteProbeComponent, data: { ...route.data, probe: name } };
});

describe('App routes', () => {
  const open = async (url: string) => {
    TestBed.configureTestingModule({ providers: [provideRouter(probeRoutes)] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return { text: harness.routeNativeElement?.textContent ?? '', path: TestBed.inject(Location).path() };
  };

  it('/guides opens the list and /store the store page', async () => {
    expect((await open('/guides')).text).toBe('page:guides');
    TestBed.resetTestingModule();
    expect((await open('/store')).text).toBe('page:store');
  });

  it('any unknown address opens the "page not found" page', async () => {
    expect((await open('/esto-no-existe')).text).toBe('page:**');
    TestBed.resetTestingModule();
    expect((await open('/guides/life-pod-eco-3')).text).toBe('page:**');
    TestBed.resetTestingModule();
    expect((await open('/home/extra')).text).toBe('page:**');
    expect(pageRoutes[pageRoutes.length - 1].path).toBe('**');
  });

  it('the guides keep opening their pages, in English and in Spanish', async () => {
    expect((await open('/guides/first-vape')).text).toBe('page:guides/first-vape');
    TestBed.resetTestingModule();
    expect((await open('/guides/salt-vs-freebase')).text).toBe('page:guides/salt-vs-freebase');
    TestBed.resetTestingModule();
    const spanish = await open('/guias/primer-vape');
    expect(spanish.text).toBe('page:guides/first-vape');
    expect(spanish.path).toBe('/guides/first-vape');
    TestBed.resetTestingModule();
    expect((await open('/guias/sales-vs-base-libre')).text).toBe('page:guides/salt-vs-freebase');
  });

  it('/promotions and /finder open their pages; the home keeps the age check data', async () => {
    expect((await open('/promotions')).text).toBe('page:promotions');
    TestBed.resetTestingModule();
    expect((await open('/finder?use=cartridge&budget=1')).text).toBe('page:finder');
    expect(pageRoutes.find(r => r.path === 'home')?.data?.['ageGate']).toBeTruthy();
  });

  it('/life-pod opens the Life Pod page', async () => {
    expect((await open('/life-pod')).text).toBe('page:life-pod');
  });

  it('the current addresses keep working', async () => {
    expect((await open('/product/617?x=1')).text).toBe('page:product/:id');
    TestBed.resetTestingModule();
    expect((await open('/catalog?categoryId=2')).text).toBe('page:catalog');
    TestBed.resetTestingModule();
    expect((await open('/cart')).text).toBe('page:cart');
    TestBed.resetTestingModule();
    expect((await open('/')).path).toBe('/home');
  });
});

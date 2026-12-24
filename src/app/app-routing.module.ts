import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { AGE_GATE_OVERLAY, ageGuard } from './core/age-gate/age.guard';

/** Addresses of the spec 09 sections and the i18n key of their name. */
export const COMING_SOON_SECTIONS: [path: string, sectionKey: string][] = [
  ['guides', 'header.guides'],
  ['store', 'header.store'],
];

/** Every page sits under one parent so the age check covers all of them. */
export const pageRoutes: Routes = [
  {
    path: 'home',
    // Home is created behind the (opaque, inert) age check so search engines can read it.
    data: { ageGate: AGE_GATE_OVERLAY },
    loadComponent: () => import('./home/home.page').then(m => m.HomePage),
  },
  {
    path: 'catalog',
    loadComponent: () => import('./catalog/catalog.page').then(m => m.CatalogPage),
  },
  {
    path: 'cart',
    loadComponent: () => import('./cart/cart.page').then(m => m.CartPage),
  },
  {
    path: 'product/:id',
    loadComponent: () => import('./product/product.page').then(m => m.ProductPage),
  },
  {
    path: 'life-pod',
    loadComponent: () => import('./life-pod/life-pod.page').then(m => m.LifePodPage),
  },
  {
    path: 'promotions',
    loadComponent: () => import('./promotions/promotions.page').then(m => m.PromotionsPage),
  },
  {
    path: 'finder',
    loadComponent: () => import('./finder/finder.page').then(m => m.FinderPage),
  },
  {
    path: 'guias/primer-vape',
    redirectTo: 'guides/first-vape',
    pathMatch: 'full',
  },
  {
    path: 'guias/sales-vs-base-libre',
    redirectTo: 'guides/salt-vs-freebase',
    pathMatch: 'full',
  },
  {
    path: 'guides/first-vape',
    loadChildren: () =>
      import('./first-vape-guide/first-vape-guide.module').then(m => m.FirstVapeGuideModule),
  },
  {
    path: 'guides/salt-vs-freebase',
    loadChildren: () =>
      import('./salt-vs-freebase-guide/salt-vs-freebase-guide.module').then(m => m.SaltVsFreebaseGuideModule),
  },
  // New sections of spec 09: temporary page until their phase is built.
  // `/guides` matches only the exact address, so the guides above keep working.
  ...COMING_SOON_SECTIONS.map(([path, sectionKey]) => ({
    path,
    pathMatch: 'full' as const,
    data: { sectionKey },
    loadComponent: () => import('./coming-soon/coming-soon.page').then(m => m.ComingSoonPage),
  })),
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full',
  },
];

export const routes: Routes = [
  {
    path: '',
    canActivateChild: [ageGuard],
    children: pageRoutes,
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule { }

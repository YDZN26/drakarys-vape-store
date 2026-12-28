import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { CATALOG_CHILDREN } from './catalog/catalog.routes';
import { AGE_GATE_OVERLAY, ageGuard } from './core/age-gate/age.guard';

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
    children: CATALOG_CHILDREN,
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
    path: 'guides',
    pathMatch: 'full',
    loadComponent: () => import('./guides/guides.page').then(m => m.GuidesPage),
  },
  {
    path: 'guides/first-vape',
    loadComponent: () => import('./first-vape-guide/first-vape-guide.page').then(m => m.FirstVapeGuidePage),
  },
  {
    path: 'guides/salt-vs-freebase',
    loadComponent: () =>
      import('./salt-vs-freebase-guide/salt-vs-freebase-guide.page').then(m => m.SaltVsFreebaseGuidePage),
  },
  {
    path: 'store',
    loadComponent: () => import('./store/store.page').then(m => m.StorePage),
  },
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full',
  },
  // Any other address (phase 7). Must stay last.
  {
    path: '**',
    loadComponent: () => import('./not-found/not-found.page').then(m => m.NotFoundPage),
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

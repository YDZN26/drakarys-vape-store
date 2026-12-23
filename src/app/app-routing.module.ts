import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { AGE_GATE_OVERLAY, ageGuard } from './core/age-gate/age.guard';

/** Every page sits under one parent so the age check covers all of them. */
export const pageRoutes: Routes = [
  {
    path: 'home',
    // Home is created behind the (opaque, inert) age check so search engines can read it.
    data: { ageGate: AGE_GATE_OVERLAY },
    loadChildren: () => import('./home/home.module').then(m => m.HomePageModule),
  },
  {
    path: 'catalog',
    loadChildren: () =>
      import('./catalog/catalog.module').then(m => m.CatalogModule),
  },
  {
    path: 'cart',
    loadChildren: () =>
      import('./cart/cart.module').then(m => m.CartModule),
  },
  {
    path: 'product/:id',
    loadChildren: () =>
      import('./product-detail/product-detail.module').then(m => m.ProductDetailModule),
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

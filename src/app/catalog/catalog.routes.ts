import { Routes } from '@angular/router';

/**
 * /catalog and /catalog/<category> (spec 09, 4.2). Child routes without a component: the
 * catalog page reads the category from the address, and Ionic keeps ONE catalog page, so
 * changing category does not stack pages and coming back from a product finds the page
 * with its filters and position.
 */
export const CATALOG_CHILDREN: Routes = [
  { path: '', pathMatch: 'full', children: [] },
  { path: ':category', children: [] },
];

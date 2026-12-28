import { Pipe, PipeTransform, inject } from '@angular/core';
import { CatalogStore } from '../catalog-data/catalog-store.service';
import { productPath } from '../catalog-data/product-address';

/**
 * Address of a product for a link: `[routerLink]="id | productLink"` (spec 09, 4.2).
 * Takes the product, or its id (the name then comes from the catalog). Not pure: the
 * address gets its name when the catalog arrives.
 */
@Pipe({ name: 'productLink', standalone: true, pure: false })
export class ProductLinkPipe implements PipeTransform {
  private readonly store = inject(CatalogStore);

  transform(product: number | { id: number; name: string } | null | undefined): string {
    if (product === null || product === undefined) return '/catalog';
    return typeof product === 'number' ? this.store.productPath(product) : productPath(product.id, product.name);
  }
}

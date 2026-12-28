import { Product } from '../../models/product.model';
import { productPath } from '../product-address';

/** `CatalogStore.productPath` for fake stores: the same address the real store gives. */
export function fakeProductPath(products: () => readonly Product[]): (id: number) => string {
  return id => productPath(id, products().find(p => p.id === id)?.name);
}

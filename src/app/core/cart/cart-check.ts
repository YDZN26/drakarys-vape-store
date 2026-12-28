// Checks the saved cart against the catalog that was just read (spec 09, 9.56):
// a product that is no longer active is removed, a quantity above the stock is
// lowered, and a product without stock stays marked as sold out (it cannot be sent).
// Only call it when the catalog was read successfully: a failed reading never empties the cart.

import { Product } from '../models/product.model';
import { CartLine } from './cart-storage';

export type CartNotice =
  | { kind: 'removed'; productId: number }
  | { kind: 'reduced'; productId: number; name: string; quantity: number }
  | { kind: 'soldOut'; productId: number; name: string };

export interface CheckedLine {
  line: CartLine;
  product: Product;
  soldOut: boolean;
}

export interface CartCheck {
  /** Lines to keep in the cart (removed ones are gone, reduced ones lowered). */
  lines: CartLine[];
  checked: CheckedLine[];
  notices: CartNotice[];
  changed: boolean;
}

export function checkCart(lines: readonly CartLine[], products: readonly Product[]): CartCheck {
  const byId = new Map(products.map(p => [p.id, p]));
  const kept: CartLine[] = [];
  const checked: CheckedLine[] = [];
  const notices: CartNotice[] = [];
  let changed = false;

  for (const line of lines) {
    const product = byId.get(line.productId);
    if (!product || !product.isActive) {
      notices.push({ kind: 'removed', productId: line.productId });
      changed = true;
      continue;
    }
    if (product.stock <= 0) {
      notices.push({ kind: 'soldOut', productId: product.id, name: product.name });
      kept.push(line);
      checked.push({ line, product, soldOut: true });
      continue;
    }
    if (line.quantity > product.stock) {
      const lowered = { productId: line.productId, quantity: product.stock };
      notices.push({ kind: 'reduced', productId: product.id, name: product.name, quantity: product.stock });
      kept.push(lowered);
      checked.push({ line: lowered, product, soldOut: false });
      changed = true;
      continue;
    }
    kept.push(line);
    checked.push({ line, product, soldOut: false });
  }
  return { lines: kept, checked, notices, changed };
}

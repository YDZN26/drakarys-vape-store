import { Injectable, computed, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { CartLine, StorageLike, loadCart, saveCart } from './cart-storage';

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * The cart: product ids and quantities, kept in this browser (spec 09, 9.56).
 * Products, stock and prices are read from the catalog and the pricing service
 * when the cart is shown; nothing else is stored.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly storage = browserStorage();

  readonly lines = signal<CartLine[]>(loadCart(this.storage));
  readonly totalItemCount = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  readonly totalItemCount$: Observable<number> = toObservable(this.totalItemCount);

  quantityOf(productId: number): number {
    return this.lines().find(l => l.productId === productId)?.quantity ?? 0;
  }

  /** Adds up to the stock (never shown). Returns how many units were added. */
  add(productId: number, quantity: number, stock: number): number {
    const current = this.quantityOf(productId);
    const next = Math.min(current + Math.max(0, quantity), Math.max(0, stock));
    if (next <= current) return 0;
    this.setQuantity(productId, next);
    return next - current;
  }

  /** 0 or less removes the line. */
  setQuantity(productId: number, quantity: number): void {
    const lines = this.lines().filter(l => l.productId !== productId);
    const index = this.lines().findIndex(l => l.productId === productId);
    if (quantity > 0) {
      const line = { productId, quantity: Math.floor(quantity) };
      if (index >= 0) lines.splice(index, 0, line);
      else lines.push(line);
    }
    this.save(lines);
  }

  remove(productId: number): void {
    this.setQuantity(productId, 0);
  }

  /** Replaces every line at once (after checking them against the catalog). */
  replace(lines: CartLine[]): void {
    this.save(lines.filter(l => l.quantity > 0));
  }

  clear(): void {
    this.save([]);
  }

  private save(lines: CartLine[]): void {
    this.lines.set(lines);
    saveCart(this.storage, lines);
  }
}

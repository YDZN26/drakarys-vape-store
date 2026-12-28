// What the cart keeps in this browser (spec 09, 9.10 and 9.56): only productId and
// quantity. Price, stock and promotions are always read from the database.

export const CART_KEY = 'drakarys_cart_v2';
/** Cart of the old page: an array of { product, quantity } with the whole product. */
export const OLD_CART_KEY = 'drakarys_cart';

export interface CartLine {
  productId: number;
  quantity: number;
}

const MAX_QUANTITY = 999;

function validLine(value: unknown): CartLine | null {
  if (!value || typeof value !== 'object') return null;
  const { productId, quantity } = value as Record<string, unknown>;
  if (!Number.isInteger(productId) || (productId as number) <= 0) return null;
  if (!Number.isInteger(quantity) || (quantity as number) <= 0) return null;
  return { productId: productId as number, quantity: Math.min(quantity as number, MAX_QUANTITY) };
}

/** Same product twice: the quantities add up. */
function merge(lines: CartLine[]): CartLine[] {
  const byId = new Map<number, number>();
  for (const line of lines) byId.set(line.productId, (byId.get(line.productId) ?? 0) + line.quantity);
  return [...byId].map(([productId, quantity]) => ({ productId, quantity: Math.min(quantity, MAX_QUANTITY) }));
}

/** Reads the new cart; anything damaged is ignored, never an error. */
export function parseCart(raw: string | null): CartLine[] | null {
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return merge(data.map(validLine).filter((l): l is CartLine => l !== null));
  } catch {
    return [];
  }
}

/** Converts the old cart ({ product: { id }, quantity }); null when it cannot be read. */
export function parseOldCart(raw: string | null): CartLine[] | null {
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return null;
    const lines = data
      .map(item => validLine({ productId: item?.product?.id, quantity: item?.quantity }))
      .filter((l): l is CartLine => l !== null);
    return merge(lines);
  } catch {
    return null;
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Loads the cart. The old cart is converted once; its key is removed only after the
 * new one was saved. A damaged cart never breaks the page.
 */
export function loadCart(storage: StorageLike | null): CartLine[] {
  if (!storage) return [];
  let current: CartLine[] | null = null;
  try {
    current = parseCart(storage.getItem(CART_KEY));
  } catch {
    return [];
  }
  if (current !== null) return current;

  let old: CartLine[] | null = null;
  try {
    old = parseOldCart(storage.getItem(OLD_CART_KEY));
  } catch {
    old = null;
  }
  if (old === null) return [];
  if (saveCart(storage, old)) {
    try {
      storage.removeItem(OLD_CART_KEY);
    } catch {
      // The old key stays; the new one is already there, so it is not read again.
    }
  }
  return old;
}

/** Saves the cart; false when the browser does not allow it (private mode, full storage). */
export function saveCart(storage: StorageLike | null, lines: CartLine[]): boolean {
  if (!storage) return false;
  try {
    const json = JSON.stringify(lines.map(l => ({ productId: l.productId, quantity: l.quantity })));
    storage.setItem(CART_KEY, json);
    return storage.getItem(CART_KEY) === json;
  } catch {
    return false;
  }
}

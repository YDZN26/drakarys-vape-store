import { Product } from '../models/product.model';

/**
 * Product names are "Model (Variant)": the variant is the text of the LAST pair of
 * parentheses at the end of the name (spec 09, 4.1). Without it, the product is a
 * model with no variants.
 */
export interface NameParts {
  model: string;
  variant: string | null;
}

const TRAILING_VARIANT = /^(.*)\(([^()]*)\)\s*$/s;

export function splitName(name: string): NameParts {
  const clean = (name ?? '').replace(/\s+/g, ' ').trim();
  const match = clean.match(TRAILING_VARIANT);
  if (!match) return { model: clean, variant: null };
  const model = match[1].trim();
  const variant = match[2].trim();
  if (!model) return { model: clean, variant: null };
  return { model, variant: variant || null };
}

/**
 * Test products the shop still uses in the sales app. They are hidden by exact name
 * (any case) until Daniel turns them off (spec 09, section 7).
 */
export const HIDDEN_TEST_PRODUCT_NAMES: readonly string[] = ['producto prueba', 'producto prueba 2'];

export function isHiddenTestProduct(name: string): boolean {
  return HIDDEN_TEST_PRODUCT_NAMES.includes((name ?? '').replace(/\s+/g, ' ').trim().toLowerCase());
}

export function isAvailable(product: Pick<Product, 'stock'>): boolean {
  return product.stock > 0;
}

/** One card in the catalog: a model with all of its variants (flavors or colors). */
export interface ProductModel {
  /** Model name exactly as in the app, without the variant. */
  name: string;
  categoryId: number | null;
  /** Ordered by producto_id, so the order never depends on the database answer. */
  variants: Product[];
  minPrice: number;
  maxPrice: number;
  /** True when at least one variant is in stock. */
  available: boolean;
  featured: boolean;
}

export function modelKey(model: string): string {
  return model.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Groups products by model. Models keep the order of their lowest producto_id.
 * No model mixes categories in the data (checked on 23 Dec 2026); if one ever did,
 * the category of its first variant is used.
 */
export function groupByModel(products: readonly Product[]): ProductModel[] {
  const sorted = [...products].sort((a, b) => a.id - b.id);
  const byKey = new Map<string, ProductModel>();
  for (const product of sorted) {
    const { model } = splitName(product.name);
    const key = modelKey(model);
    let group = byKey.get(key);
    if (!group) {
      group = {
        name: model,
        categoryId: product.categoryId,
        variants: [],
        minPrice: product.price,
        maxPrice: product.price,
        available: false,
        featured: false,
      };
      byKey.set(key, group);
    }
    group.variants.push(product);
    group.minPrice = Math.min(group.minPrice, product.price);
    group.maxPrice = Math.max(group.maxPrice, product.price);
    group.available ||= isAvailable(product);
    group.featured ||= product.featured;
  }
  return [...byKey.values()];
}

// WhatsApp order message of the current cart page (spec 09, phase 4): same layout as
// before, now with the kit discounts and the total of the pricing service. The final
// format (always in Spanish, name and delivery) comes in phase 5.
// Product names are always the exact names of the app.

import { CartPricing, roundCents } from '../pricing/pricing-engine';
import { Product } from '../models/product.model';
import { CartLine } from './cart-storage';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

const money = (amount: number) => amount.toFixed(2);

export interface OrderMessageInput {
  lines: readonly CartLine[];
  products: ReadonlyMap<number, Product>;
  /** Pricing with promotions, or (when they could not be read) with list prices only. */
  pricing: CartPricing;
  promotionsFailed: boolean;
  origin: string;
}

export function buildOrderMessage(input: OrderMessageInput, t: Translate): string {
  const blocks = input.lines
    .map(line => ({ line, product: input.products.get(line.productId) }))
    .filter((x): x is { line: CartLine; product: Product } => !!x.product)
    .map(({ line, product }) =>
      [
        `*${product.name}*`,
        t('cart.whatsappMessage.quantityLabel', { quantity: line.quantity }),
        t('cart.whatsappMessage.priceLabel', { price: money(product.price) }),
        t('cart.whatsappMessage.urlLabel', { url: `${input.origin}/product/${product.id}` }),
      ].join('\n'),
    );

  const discounts: string[] = [];
  if (!input.promotionsFailed) {
    for (const kit of input.pricing.kits) {
      discounts.push(t('cart.whatsappMessage.kitDiscount', { name: kit.name, amount: money(kit.discount) }));
    }
    const priceSavings = roundCents(
      input.pricing.lines.reduce((sum, l) => sum + (l.listPrice - l.unitPrice) * l.quantity, 0),
    );
    if (priceSavings > 0) discounts.push(t('cart.whatsappMessage.promoDiscount', { amount: money(priceSavings) }));
  }

  const total = input.promotionsFailed
    ? t('cart.whatsappMessage.totalWithoutPromotions', { total: money(input.pricing.total) })
    : t('cart.whatsappMessage.totalLabel', { total: money(input.pricing.total) });

  return [
    t('cart.whatsappMessage.greeting'),
    '',
    blocks.join('\n\n'),
    '',
    ...(discounts.length ? [...discounts, ''] : []),
    total,
    '',
    t('cart.whatsappMessage.thanks'),
  ].join('\n');
}

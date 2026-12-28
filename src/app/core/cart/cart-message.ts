// WhatsApp order message (spec 09, 4.7). Always in Spanish and with the exact product
// names of the app, whatever language the customer browses in: the store finds each
// product without guessing. The preview on the cart page shows this same text.

import { CartPricing, roundCents } from '../pricing/pricing-engine';
import { Product } from '../models/product.model';
import { CartLine } from './cart-storage';
import { NAME_MAX, OrderDetails, ZONE_MAX, chosenLocation, cleanCustomerText } from './order-details';
import { splitZone } from './order-location';

export interface OrderMessageInput {
  lines: readonly CartLine[];
  products: ReadonlyMap<number, Product>;
  /** Pricing with promotions, or (when they could not be read) with list prices only. */
  pricing: CartPricing;
  promotionsFailed: boolean;
  details: OrderDetails;
}

/** "Bs. 185", "Bs. 1.250", "Bs. 20,50": no decimals unless there are cents. */
export function messageAmount(amount: number): string {
  const cents = Math.round(Math.abs(amount) * 100);
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fraction = cents % 100;
  return `Bs. ${whole}${fraction ? ',' + String(fraction).padStart(2, '0') : ''}`;
}

/** One line per kit; the same kit repeated is summed: "Descuento Life Pod Eco II Kit (x2): Bs. 70". */
function kitLines(pricing: CartPricing): string[] {
  const byPromotion = new Map<number, { name: string; count: number; discount: number }>();
  for (const kit of pricing.kits) {
    const entry = byPromotion.get(kit.promotionId) ?? { name: kit.name, count: 0, discount: 0 };
    entry.count++;
    entry.discount = roundCents(entry.discount + kit.discount);
    byPromotion.set(kit.promotionId, entry);
  }
  return Array.from(byPromotion.values())
    .filter(k => k.discount > 0)
    .map(k => `*Descuento ${k.name}${k.count > 1 ? ` (x${k.count})` : ''}:* ${messageAmount(k.discount)}`);
}

export function buildOrderMessage(input: OrderMessageInput): string {
  const charged = new Map(input.pricing.lines.map(l => [l.productId, l]));
  const products = input.lines
    .map(line => ({ line, product: input.products.get(line.productId) }))
    .filter((x): x is { line: CartLine; product: Product } => !!x.product)
    .map(({ line, product }) => {
      // A product on promotion shows its promotion price (kits are discounted apart).
      const unit = charged.get(product.id)?.unitPrice ?? product.price;
      return `* ${line.quantity} x ${product.name}: ${messageAmount(unit * line.quantity)}`;
    });

  const discounts = input.promotionsFailed ? [] : kitLines(input.pricing);
  const total = input.promotionsFailed
    ? `*Total sin promociones, por confirmar:* ${messageAmount(input.pricing.total)}`
    : `*Total:* ${messageAmount(input.pricing.total)}`;

  const name = cleanCustomerText(input.details.name, NAME_MAX);
  // The link comes out before cleaning, so neither the cleaning nor the limit touch it.
  const zone = cleanCustomerText(splitZone(input.details.zone).text, ZONE_MAX);
  const location = chosenLocation(input.details);
  const delivery = input.details.delivery === 'delivery' ? `Por delivery${zone ? ', ' + zone : ''}` : 'Recojo en la tienda';

  return [
    '*Hola Drakarys, quiero hacer este pedido:*',
    '',
    ...products,
    '',
    ...discounts,
    total,
    '',
    ...(name ? [`*Nombre:* ${name}`] : []),
    `*Entrega:* ${delivery}`,
    ...(location ? [`*Ubicación:* ${location.url}`] : []),
  ].join('\n');
}

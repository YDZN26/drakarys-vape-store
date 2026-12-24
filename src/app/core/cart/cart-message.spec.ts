import { Product } from '../models/product.model';
import { priceCart } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { buildOrderMessage } from './cart-message';

const product = (id: number, name: string, price: number): Product => ({
  id, name, price, stock: 5, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});

const KIT: Promotion = {
  id: 3, name: 'Life Pod Eco II Kit', kind: 'kit', kitPrice: 335, mode: null, value: null, start: new Date(0), end: null, active: true,
  productIds: [],
  groups: [
    { id: 5, name: 'Bateria Life Pod Eco II', quantity: 1, order: 1, productIds: [36] },
    { id: 6, name: 'Cartucho Life Pod Eco II 10000 Puffs', quantity: 1, order: 2, productIds: [37] },
  ],
};

const TEXTS: Record<string, string> = {
  'cart.whatsappMessage.greeting': 'Hola, quiero comprar:',
  'cart.whatsappMessage.quantityLabel': 'Cantidad: {{quantity}}',
  'cart.whatsappMessage.priceLabel': 'Precio: Bs. {{price}}',
  'cart.whatsappMessage.urlLabel': 'URL: {{url}}',
  'cart.whatsappMessage.kitDiscount': 'Descuento {{name}}: Bs. {{amount}}',
  'cart.whatsappMessage.promoDiscount': 'Descuento por promoción: Bs. {{amount}}',
  'cart.whatsappMessage.totalLabel': 'Precio Total: Bs. {{total}}',
  'cart.whatsappMessage.totalWithoutPromotions': 'Total sin promociones, por confirmar: Bs. {{total}}',
  'cart.whatsappMessage.thanks': 'Gracias.',
};
const t = (key: string, params: Record<string, unknown> = {}) =>
  Object.entries(params).reduce((text, [k, v]) => text.replace(`{{${k}}}`, String(v)), TEXTS[key] ?? key);

describe('order message', () => {
  const battery = product(36, 'Batería Life Pod Eco II', 185);
  const cartridge = product(37, 'Cartucho Life Pod Eco II 10000 Puffs (Fresa)', 185);
  const lines = [{ productId: 36, quantity: 1 }, { productId: 37, quantity: 1 }];
  const products = new Map([[36, battery], [37, cartridge]]);
  const items = [{ productId: 36, listPrice: 185, quantity: 1 }, { productId: 37, listPrice: 185, quantity: 1 }];

  it('carries the exact names, the kit discount and the total of the pricing service', () => {
    const message = buildOrderMessage(
      { lines, products, pricing: priceCart(items, [KIT]), promotionsFailed: false, origin: 'https://x' },
      t,
    );
    expect(message).toContain('*Batería Life Pod Eco II*');
    expect(message).toContain('*Cartucho Life Pod Eco II 10000 Puffs (Fresa)*');
    expect(message).toContain('Descuento Life Pod Eco II Kit: Bs. 35.00');
    expect(message).toContain('Precio Total: Bs. 335.00');
  });

  it('without promotions it says "Total sin promociones, por confirmar"', () => {
    const message = buildOrderMessage(
      { lines, products, pricing: priceCart(items, []), promotionsFailed: true, origin: 'https://x' },
      t,
    );
    expect(message).not.toContain('Descuento');
    expect(message).toContain('Total sin promociones, por confirmar: Bs. 370.00');
  });
});

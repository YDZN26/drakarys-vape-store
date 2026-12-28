import { Product } from '../models/product.model';
import { priceCart } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { buildOrderMessage, messageAmount } from './cart-message';
import { CartLine } from './cart-storage';
import { EMPTY_DETAILS, OrderDetails, cleanCustomerText } from './order-details';

const product = (id: number, name: string, price: number): Product => ({
  id, name, price, stock: 5, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});
const kit = (id: number, name: string, price: number, groups: number[][]): Promotion => ({
  id, name, kind: 'kit', kitPrice: price, mode: null, value: null, start: new Date(0), end: null, active: true, productIds: [],
  groups: groups.map((ids, i) => ({ id: id * 10 + i, name: 'G', quantity: 1, order: i + 1, productIds: ids })),
});

// Names and prices of the app on 24 Dec 2026.
const CATALOG = [
  product(35, 'Batería Life Pod Eco I', 145),
  product(36, 'Batería Life Pod Eco II', 185),
  product(38, 'Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice)', 185),
  product(41, 'Cartucho Life Pod Eco II 10000 Puffs (Capuccino)', 185),
  product(56, 'Cartucho Life Pod Eco Pro 8000 Puffs (Monster Drink)', 165),
  product(151, 'Maxbar Jupiter By Vapengin 20000 Puffs (Grape Ice/ Watermelon Ice)', 285),
  product(580, 'Cartucho Life Pod Eco III 20000 Puffs (Blueberry Bubblegum)', 235),
];
const PROMOTIONS: Promotion[] = [
  kit(3, 'Life Pod Eco II Kit', 335, [[36], [38, 41]]),
  kit(10, 'Kit Life pod Eco I', 265, [[35], [56]]),
  {
    id: 9, name: 'Promo Navideña', kind: 'price', kitPrice: null, mode: 'fixed', value: 199, start: new Date(0),
    end: new Date('2027-01-01T03:59:59Z'), active: true, groups: [], productIds: [151],
  },
];
const NOW = new Date('2026-12-24T15:00:00Z');

const message = (items: [number, number][], partial: Partial<OrderDetails>, promotionsFailed = false) => {
  const details: OrderDetails = { ...EMPTY_DETAILS, ...partial };
  const lines: CartLine[] = items.map(([productId, quantity]) => ({ productId, quantity }));
  const products = new Map(CATALOG.map(p => [p.id, p]));
  const input = lines.map(l => ({ productId: l.productId, listPrice: products.get(l.productId)!.price, quantity: l.quantity }));
  const pricing = priceCart(input, promotionsFailed ? [] : PROMOTIONS, NOW);
  return buildOrderMessage({ lines, products, pricing, promotionsFailed, details });
};

describe('order message (spec 09, 4.7)', () => {
  it('kit with pickup', () => {
    expect(message([[36, 1], [38, 1]], { name: 'Carla', delivery: 'pickup', zone: '' })).toBe(
      [
        '*Hola Drakarys, quiero hacer este pedido:*',
        '',
        '* 1 x Batería Life Pod Eco II: Bs. 185',
        '* 1 x Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice): Bs. 185',
        '',
        '*Descuento Life Pod Eco II Kit:* Bs. 35',
        '*Total:* Bs. 335',
        '',
        '*Nombre:* Carla',
        '*Entrega:* Recojo en la tienda',
      ].join('\n'),
    );
  });

  it('Maxbar on promotion with its promotion price, delivery by motorbike', () => {
    expect(message([[151, 2], [580, 1]], { name: 'Jorge', delivery: 'delivery', zone: 'Zona Garcilazo' })).toBe(
      [
        '*Hola Drakarys, quiero hacer este pedido:*',
        '',
        '* 2 x Maxbar Jupiter By Vapengin 20000 Puffs (Grape Ice/ Watermelon Ice): Bs. 398',
        '* 1 x Cartucho Life Pod Eco III 20000 Puffs (Blueberry Bubblegum): Bs. 235',
        '',
        '*Total:* Bs. 633',
        '',
        '*Nombre:* Jorge',
        '*Entrega:* Por delivery, Zona Garcilazo',
      ].join('\n'),
    );
  });

  it('without a name: no name line (Eco I kit: 145 + 165 − 45 = 265)', () => {
    expect(message([[35, 1], [56, 1]], EMPTY_DETAILS)).toBe(
      [
        '*Hola Drakarys, quiero hacer este pedido:*',
        '',
        '* 1 x Batería Life Pod Eco I: Bs. 145',
        '* 1 x Cartucho Life Pod Eco Pro 8000 Puffs (Monster Drink): Bs. 165',
        '',
        '*Descuento Kit Life pod Eco I:* Bs. 45',
        '*Total:* Bs. 265',
        '',
        '*Entrega:* Recojo en la tienda',
      ].join('\n'),
    );
  });

  it('the same kit twice is summed in one line', () => {
    const text = message([[36, 2], [38, 1], [41, 1]], EMPTY_DETAILS);
    expect(text).toContain('*Descuento Life Pod Eco II Kit (x2):* Bs. 70\n*Total:* Bs. 670');
    expect(text).toContain('* 2 x Batería Life Pod Eco II: Bs. 370');
  });

  it('two different kits, one line each (in the order the engine applies them)', () => {
    const text = message([[36, 1], [38, 1], [35, 1], [56, 1]], EMPTY_DETAILS);
    expect(text).toContain('*Descuento Kit Life pod Eco I:* Bs. 45\n*Descuento Life Pod Eco II Kit:* Bs. 35\n*Total:* Bs. 600');
  });

  it('promotions that could not be read: list prices, no discounts, "por confirmar"', () => {
    const text = message([[36, 1], [38, 1], [151, 1]], EMPTY_DETAILS, true);
    expect(text).not.toContain('Descuento');
    expect(text).toContain('Bs. 285');
    expect(text).toContain('*Total sin promociones, por confirmar:* Bs. 655');
  });

  it('delivery without a zone', () => {
    expect(message([[36, 1]], { name: '', delivery: 'delivery', zone: '   ' })).toMatch(/\*Entrega:\* Por delivery$/);
  });

  it('the customer text cannot break the format and is limited', () => {
    const text = message([[36, 1]], { name: '*Carla*\n_la_ ~jefa~ `x`', delivery: 'delivery', zone: 'Calle\r\nJunín\u0000 #5' });
    expect(text).toContain('*Nombre:* Carla la jefa x\n*Entrega:* Por delivery, Calle Junín #5');
    expect(cleanCustomerText('a'.repeat(100), 40).length).toBe(40);
    expect(cleanCustomerText('ñ'.repeat(130), 120)).toBe('ñ'.repeat(120));
  });

  describe('location', () => {
    const gps = { lat: -19.0478, lng: -65.2596, accuracy: 20 };
    const gpsUrl = 'https://www.google.com/maps/search/?api=1&query=-19.047800,-65.259600';
    const link = 'https://www.google.com/maps/place/Casa_de_Carla/@-19.04,-65.25,17z/data=!4m2~x';

    it('on its own line, after the delivery', () => {
      expect(message([[36, 1]], { delivery: 'delivery', zone: 'Zona Garcilazo', gps, locationFrom: 'gps' })).toMatch(
        /\*Entrega:\* Por delivery, Zona Garcilazo\n\*Ubicación:\* https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-19\.047800,-65\.259600$/,
      );
    });

    it('a pasted link is not damaged by the cleaning or the limit, and leaves the zone', () => {
      const text = message([[36, 1]], { delivery: 'delivery', zone: `${'a'.repeat(130)} ${link}`, locationFrom: 'link' });
      expect(text).toContain(`*Entrega:* Por delivery, ${'a'.repeat(120)}\n*Ubicación:* ${link}`);
    });

    it('the last one the customer set wins', () => {
      expect(message([[36, 1]], { delivery: 'delivery', zone: link, gps, locationFrom: 'gps' })).toContain(`*Ubicación:* ${gpsUrl}`);
      expect(message([[36, 1]], { delivery: 'delivery', zone: link, gps, locationFrom: 'link' })).toContain(`*Ubicación:* ${link}`);
    });

    it('not sent with pickup at the store', () => {
      const text = message([[36, 1]], { delivery: 'pickup', zone: link, gps, locationFrom: 'gps' });
      expect(text).not.toContain('Ubicación');
      expect(text).not.toContain('google');
    });
  });

  it('always in Spanish, with the exact names of the app', () => {
    const text = message([[36, 1]], EMPTY_DETAILS);
    expect(text).toContain('Batería Life Pod Eco II');
    expect(text).not.toMatch(/Battery|Order|Pickup/);
  });

  it('amounts without decimals unless there are cents', () => {
    expect(messageAmount(185)).toBe('Bs. 185');
    expect(messageAmount(1250)).toBe('Bs. 1.250');
    expect(messageAmount(20.5)).toBe('Bs. 20,50');
    expect(messageAmount(20.625)).toBe('Bs. 20,63');
  });
});

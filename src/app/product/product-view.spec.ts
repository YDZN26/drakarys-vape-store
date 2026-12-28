import { groupByModel } from '../core/catalog-data/model-grouping';
import { buildModelViews } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { CartItemInput, priceCart } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { addOptions, boliviaDate, modelOfProduct, promotionEnd, variantsOf } from './product-view';

const p = (id: number, name: string, price: number, stock = 5): Product => ({
  id, name, price, stock, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});

const kit = (id: number, name: string, price: number, groups: number[][]): Promotion => ({
  id, name, kind: 'kit', kitPrice: price, mode: null, value: null, start: new Date(0), end: null, active: true, productIds: [],
  groups: groups.map((ids, i) => ({ id: id * 10 + i, name: i ? 'Cartucho' : 'Bateria', quantity: 1, order: i + 1, productIds: ids })),
});

// Data of 24 Dec 2026 (prices and kits), with the ids of the app.
const CATALOG = [
  p(35, 'Batería Life Pod Eco I', 145),
  p(36, 'Batería Life Pod Eco II', 185),
  p(37, 'Cartucho Life Pod Eco II 10000 Puffs (Strawberry Watermelon)', 185, 0),
  p(38, 'Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice)', 185),
  p(59, 'Cartucho Life Pod Eco Pro 8000 Puffs (Banana Ice)', 165),
  p(578, 'Batería Life Pod Eco III + Adaptador Eco II', 235),
  p(580, 'Cartucho Life Pod Eco III 20000 Puffs (Blueberry Bubblegum)', 235),
  p(581, 'Cartucho Life Pod Eco III 20000 Puffs (Passion Fruit Bubblegum)', 235),
  p(617, 'Kit Life Pod Eco III (Blueberry Bubblegum)', 405),
  p(31, 'Batería Waka Creator (Plomo)', 185),
  p(32, 'Batería Waka Creator (Negro)', 185),
  p(25, 'Cartucho Waka Creator 15000 Puffs (Fresa)', 185),
];
const PROMOTIONS = [
  kit(3, 'Life Pod Eco II Kit', 335, [[36], [37, 38]]),
  kit(8, 'Life Pod Kit Eco III + Adaptador Eco II', 435, [[578], [580, 581]]),
];

describe('product page logic (spec 09, phase 4)', () => {
  const build = (products: Product[]) => buildModelViews(groupByModel(products), { prices: null, kits: [] }, products);
  const context = (products = CATALOG, cart: { productId: number; quantity: number }[] = [], promotionsFailed = false) => ({
    models: build(products),
    cart,
    priceItems: (items: readonly CartItemInput[]) => priceCart(items, PROMOTIONS),
    basePrice: (x: Product) => x.price,
    promotionsFailed,
  });
  const optionsFor = (productId: number, quantity = 1, ctx = context()) => {
    const model = modelOfProduct(ctx.models, productId)!;
    const variant = variantsOf(model).find(v => v.product.id === productId)!;
    return addOptions(model, variant, quantity, ctx);
  };

  it('finds the model of a product and its variants', () => {
    const model = modelOfProduct(build(CATALOG), 38)!;
    expect(model.name).toBe('Cartucho Life Pod Eco II 10000 Puffs');
    expect(variantsOf(model).map(v => [v.name, v.available])).toEqual([['Strawberry Watermelon', false], ['Coconut Water Ice', true]]);
    expect(modelOfProduct(build(CATALOG), 999)).toBeNull();
  });

  it('Eco II cartridge: the Eco II battery, kit Bs. 335, saves Bs. 35', () => {
    const [offer] = optionsFor(38).offers;
    expect(offer).toEqual(jasmine.objectContaining({ kind: 'battery', fitting: null, total: 335, savings: 35 }));
    expect((offer as { battery: Product }).battery.id).toBe(36);
  });

  it('several cartridges with the battery: one battery, the same total as the cart', () => {
    const [offer] = optionsFor(38, 2).offers;
    expect(offer).toEqual(jasmine.objectContaining({ total: 520 }));
    expect(priceCart([{ productId: 38, listPrice: 185, quantity: 2 }, { productId: 36, listPrice: 185, quantity: 1 }], PROMOTIONS).total).toBe(520);
  });

  it('Eco Pro cartridge: the Eco I battery (Bs. 310, no kit, no savings)', () => {
    const [offer] = optionsFor(59).offers;
    expect(offer).toEqual(jasmine.objectContaining({ kind: 'battery', fitting: null, total: 310, savings: 0 }));
    expect((offer as { battery: Product }).battery.id).toBe(35);
  });

  it('Eco Pro without the Eco I: the Eco II battery, saying it needs the adapter ring', () => {
    const products = CATALOG.map(x => (x.id === 35 ? { ...x, stock: 0 } : x));
    const [offer] = optionsFor(59, 1, context(products)).offers;
    expect(offer).toEqual(jasmine.objectContaining({ kind: 'battery', fitting: 'ring', total: 350 }));
  });

  it('a battery already in the cart is not offered again', () => {
    const result = optionsFor(38, 1, context(CATALOG, [{ productId: 36, quantity: 1 }]));
    expect(result.batteryInCart).toBeTrue();
    expect(result.offers).toEqual([]);
    // The Eco II battery also works with Eco Pro (with the adapter ring).
    expect(optionsFor(59, 1, context(CATALOG, [{ productId: 36, quantity: 1 }])).batteryInCart).toBeTrue();
  });

  it('Eco III cartridge: the battery with adapter (Bs. 435) and the sealed kit with the same flavor (Bs. 405)', () => {
    const offers = optionsFor(580).offers;
    expect(offers.map(o => [o.kind, o.total])).toEqual([['battery', 435], ['sealedKit', 405]]);
    // A flavor the sealed kit does not have: only the battery.
    expect(optionsFor(581).offers.map(o => o.kind)).toEqual(['battery']);
  });

  it('a battery in colors offers its available colors to choose from', () => {
    const [offer] = optionsFor(25).offers as { batteryChoices: Product[] }[];
    expect(offer.batteryChoices.map(b => b.id)).toEqual([31, 32]);
  });

  it('nothing to add when the variant is sold out or the promotions failed', () => {
    expect(optionsFor(37).offers).toEqual([]);
    expect(optionsFor(38, 1, context(CATALOG, [], true)).offers).toEqual([]);
  });

  it('promotion end in Bolivia time', () => {
    const end = new Date('2027-01-01T03:59:59Z');
    const promotions = [{ ...PROMOTIONS[0], id: 9, kind: 'price' as const, end }];
    expect(promotionEnd(9, promotions)).toBe(end);
    expect(promotionEnd(null, promotions)).toBeNull();
    expect(boliviaDate(end, 'es')).toBe('31 de diciembre');
    expect(boliviaDate(end, 'en')).toBe('December 31');
    expect(boliviaDate(new Date('2027-01-05T22:00:00Z'), 'es')).toBe('5 de enero, 18:00');
  });
});

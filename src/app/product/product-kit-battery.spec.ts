import { CREATOR_KIT, PRODUCTS, PROMOTIONS, catalogOf, product } from '../core/catalog-data/testing/phase6.fixture';
import { Promotion } from '../core/pricing/promotion.model';
import { addOptions, modelOfProduct, variantsOf } from './product-view';

describe('battery offer from the kits of the app (spec 09, 9.67 and 9.69)', () => {
  const offerFor = (productId: number, products = PRODUCTS, promotions: Promotion[] = PROMOTIONS, preferredBatteryId: number | null = null) => {
    const c = catalogOf(products, promotions);
    const model = modelOfProduct(c.models, productId)!;
    const variant = variantsOf(model).find(v => v.product.id === productId)!;
    return addOptions(model, variant, 1, {
      models: c.models, cart: [], priceItems: c.priceItems, basePrice: c.basePrice, promotionsFailed: false,
      kits: c.pricing.kits, preferredBatteryId,
    }).offers.find(o => o.kind === 'battery');
  };

  it('a cartridge without a confirmed battery gets the battery of its kit, at the kit total', () => {
    const products = [...PRODUCTS, product(500, 'Batería Relx Infinity', 150), product(501, 'Cartucho Relx Infinity Pod (Mint)', 60)];
    const invented: Promotion = { ...CREATOR_KIT, id: 99, name: 'Kit Relx Infinity', kitPrice: 180, groups: [
      { id: 991, name: 'Batería Relx Infinity', quantity: 1, order: 1, productIds: [500] },
      { id: 992, name: 'Cartucho Relx Infinity', quantity: 1, order: 2, productIds: [501] },
    ] };
    expect(offerFor(501, products, PROMOTIONS)).toBeUndefined();
    const offer = offerFor(501, products, [...PROMOTIONS, invented])!;
    expect(offer.kind === 'battery' && [offer.battery.id, offer.total]).toEqual([500, 180]);
  });

  it('the battery asked by "Elegir sabor" is the one offered', () => {
    const plain = offerFor(25)!;
    const asked = offerFor(25, PRODUCTS, PROMOTIONS, 32)!;
    expect(plain.kind === 'battery' && plain.battery.id).toBe(31);
    expect(asked.kind === 'battery' && [asked.battery.id, asked.total]).toEqual([32, CREATOR_KIT.kitPrice!]);
  });
});

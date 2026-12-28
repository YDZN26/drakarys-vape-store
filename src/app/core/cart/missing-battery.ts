// "¿Ya tienes la batería?" in the cart (spec 09, 9.60): only for cartridges with a
// confirmed battery (CARTRIDGE_COMPATIBILITY). The battery offered is the available one
// that raises the total the least; that raise, from the pricing engine, is the price shown.

import { isAvailable } from '../catalog-data/model-grouping';
import { ModelView } from '../catalog-data/model-view';
import { Product } from '../models/product.model';
import { CartItemInput, CartPricing } from '../pricing/pricing-engine';
import { Fitting, compatibilityOf } from '../../product/content/compatibility';
import { modelByName, modelOfProduct } from '../../product/product-view';

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface MissingBattery {
  /** Same for every cartridge that takes the same batteries; used to close the notice. */
  key: string;
  /** Exact model name of the cartridge in the cart. */
  cartridge: string;
  battery: Product;
  fitting: Fitting | null;
  /** How much the total goes up with this battery (the kit discount included). */
  extra: number;
}

export function missingBatteries(
  items: readonly CartItem[],
  context: {
    models: readonly ModelView[];
    priceItems: (items: readonly CartItemInput[]) => CartPricing;
    dismissed: ReadonlySet<string>;
  },
): MissingBattery[] {
  const inCart = new Set(items.map(i => i.product.id));
  const cartInput = items.map(i => ({ productId: i.product.id, listPrice: i.product.price, quantity: i.quantity }));
  const now = context.priceItems(cartInput).total;
  const result: MissingBattery[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const model = modelOfProduct(context.models, item.product.id);
    const compatibility = model ? compatibilityOf(model.name) : null;
    if (!model || !compatibility) continue;
    const key = compatibility.batteries.map(b => b.battery).join(' | ');
    if (seen.has(key)) continue;
    seen.add(key);
    if (context.dismissed.has(key)) continue;

    const batteryModels = compatibility.batteries.map(option => ({ option, model: modelByName(context.models, option.battery) }));
    if (batteryModels.some(b => b.model?.variants.some(v => inCart.has(v.id)))) continue;

    let best: MissingBattery | null = null;
    for (const { option, model: batteryModel } of batteryModels) {
      for (const battery of batteryModel?.variants.filter(isAvailable) ?? []) {
        const extra = Math.round(
          (context.priceItems([...cartInput, { productId: battery.id, listPrice: battery.price, quantity: 1 }]).total - now) * 100,
        ) / 100;
        if (!best || extra < best.extra - 0.005) {
          best = { key, cartridge: model.name, battery, fitting: option.fitting, extra };
        }
      }
    }
    if (best) result.push(best);
  }
  return result;
}

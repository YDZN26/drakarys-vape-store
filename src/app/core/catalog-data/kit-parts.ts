// What the kits of the app say about which pieces go together (spec 09, 9.69). A kit
// created in the app is the store's own confirmation that its battery and cartridge work
// together, so they show up in the product, /promotions and /finder without code changes.

import { Promotion } from '../pricing/promotion.model';
import { kitPartnerOf } from './model-view';

/** Ids of the batteries that make a kit with any of these cartridge ids. */
export function kitBatteryIds(cartridgeIds: ReadonlySet<number>, kits: readonly Promotion[]): Set<number> {
  const batteries = new Set<number>();
  for (const kit of kits) {
    if (kit.kind !== 'kit') continue;
    const hasCartridge = kit.groups.some(g => kitPartnerOf(g.name) !== 'battery' && g.productIds.some(id => cartridgeIds.has(id)));
    if (!hasCartridge) continue;
    kit.groups.filter(g => kitPartnerOf(g.name) === 'battery').forEach(g => g.productIds.forEach(id => batteries.add(id)));
  }
  return batteries;
}

/** Ids of the cartridges that make a kit with a battery (groups named "Batería…" and "Cartucho…" or unnamed). */
export function kitCartridgeIds(kits: readonly Promotion[]): Set<number> {
  const cartridges = new Set<number>();
  for (const kit of kits) {
    if (kit.kind !== 'kit' || !kit.groups.some(g => kitPartnerOf(g.name) === 'battery')) continue;
    kit.groups.filter(g => kitPartnerOf(g.name) !== 'battery').forEach(g => g.productIds.forEach(id => cartridges.add(id)));
  }
  return cartridges;
}

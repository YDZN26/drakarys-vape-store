import { ORDER_DETAILS_KEY, loadDetails } from './order-details';

function storage(value: unknown) {
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  return { getItem: () => raw, setItem: () => undefined, removeItem: () => undefined };
}

describe('order details (spec 09, 4.7)', () => {
  it('reads delivery, and the phase 5 name "moto" as delivery', () => {
    expect(loadDetails(storage({ name: 'Carla', delivery: 'delivery', zone: 'Zona Garcilazo' })).delivery).toBe('delivery');
    expect(loadDetails(storage({ name: '', delivery: 'moto', zone: '' })).delivery).toBe('delivery');
    expect(loadDetails(storage({ delivery: 'plane' })).delivery).toBe('pickup');
  });

  it('broken or missing data gives empty details', () => {
    expect(loadDetails(storage('{')).name).toBe('');
    expect(loadDetails(null).delivery).toBe('pickup');
    expect(ORDER_DETAILS_KEY).toBe('drakarys_order_details');
  });
});

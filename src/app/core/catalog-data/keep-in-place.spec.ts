import { keepInPlace } from './keep-in-place';

interface Item {
  key: string;
  soldOut?: boolean;
}
const items = (...keys: string[]): Item[] => keys.map(key => ({ key }));
const keys = (list: Item[]) => list.map(i => i.key + (i.soldOut ? '*' : ''));

describe('keepInPlace (spec 09, 9.85)', () => {
  const run = (previous: Item[], fresh: Item[], soldOut: Item[] = []) =>
    keys(keepInPlace(previous, fresh, new Map(soldOut.map(i => [i.key, i])), i => i.key));

  it('a model that sold out stays in its place, marked', () => {
    expect(run(items('a', 'b', 'c'), items('a', 'c'), [{ key: 'b', soldOut: true }])).toEqual(['a', 'b*', 'c']);
  });

  it('a new model appears in its place without moving the others', () => {
    expect(run(items('a', 'b', 'c'), items('a', 'n', 'b', 'c'))).toEqual(['a', 'n', 'b', 'c']);
    expect(run(items('a', 'b'), items('n', 'a', 'b'))).toEqual(['n', 'a', 'b']);
    expect(run(items('a', 'b'), items('a', 'b', 'n'))).toEqual(['a', 'b', 'n']);
  });

  it('a new price does not make anything jump: the order on screen stays', () => {
    expect(run(items('a', 'b', 'c'), items('c', 'a', 'b'))).toEqual(['a', 'b', 'c']);
  });

  it('a model no longer sold leaves', () => {
    expect(run(items('a', 'b', 'c'), items('a', 'c'))).toEqual(['a', 'c']);
  });

  it('the new data of each model is used', () => {
    const result = keepInPlace([{ key: 'a', soldOut: false }], [{ key: 'a', soldOut: true }], new Map(), (i: Item) => i.key);
    expect(result).toEqual([{ key: 'a', soldOut: true }]);
  });
});

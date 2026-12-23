import { toSafeInternalUrl } from './return-url';

describe('toSafeInternalUrl', () => {
  const origin = 'https://drakarysvapestore.com';

  it('keeps an in-app path with its query params and hash', () => {
    expect(toSafeInternalUrl('/catalog?categoryId=2&search=uva%20ice', origin))
      .toBe('/catalog?categoryId=2&search=uva%20ice');
    expect(toSafeInternalUrl('/product/617', origin)).toBe('/product/617');
    expect(toSafeInternalUrl('/guides/first-vape#tipos', origin)).toBe('/guides/first-vape#tipos');
  });

  it('rejects external addresses', () => {
    for (const value of [
      'https://evil.example/product/617',
      'http://drakarysvapestore.com.evil.example/',
      '//evil.example/product/617',
      '/\\evil.example',
      '\\\\evil.example',
      'javascript:alert(1)',
      'product/617',
      '/\t/evil.example',
      '',
    ]) {
      expect(toSafeInternalUrl(value, origin)).withContext(value).toBeNull();
    }
  });

  it('rejects values that are not strings', () => {
    expect(toSafeInternalUrl(undefined, origin)).toBeNull();
    expect(toSafeInternalUrl(['/product/617'], origin)).toBeNull();
  });
});

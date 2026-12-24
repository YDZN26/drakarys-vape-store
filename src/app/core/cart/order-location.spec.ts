import { fakeAsync, tick } from '@angular/core/testing';
import { MAP_LINK_MAX, gpsLink, isMapsLink, locate, removeLink, splitZone } from './order-location';

describe('order location (spec 09, 4.7)', () => {
  it('accepts only https Google Maps links', () => {
    for (const ok of [
      'https://maps.app.goo.gl/AbC123xyz',
      'https://goo.gl/maps/AbC123',
      'https://www.google.com/maps/place/Sucre/@-19.0478,-65.2596,17z/data=!3m1!4b1',
      'https://google.com.bo/maps?q=-19.04,-65.25',
      'https://maps.google.com/?q=-19.04,-65.25',
      'https://www.google.com/maps/search/?api=1&query=-19.047800,-65.259600',
    ]) {
      expect(isMapsLink(ok)).withContext(ok).toBeTrue();
    }
    for (const bad of [
      'http://maps.app.goo.gl/AbC123',
      'https://maps.app.goo.gl/',
      'https://goo.gl/AbC123',
      'https://www.google.com/search?q=maps',
      'https://google.com.evil.com/maps',
      'https://maps.google.com.evil.com/x',
      'https://user:pw@maps.google.com/x',
      'https://maps.google.com:8443/x',
      'https://evil.com/maps.app.goo.gl/x',
      'javascript:alert(1)',
      'https://www.google.com/maps/' + 'a'.repeat(MAP_LINK_MAX),
    ]) {
      expect(isMapsLink(bad)).withContext(bad).toBeFalse();
    }
  });

  it('takes the link out of the zone untouched, with _ ~ * and the punctuation after it', () => {
    const link = 'https://www.google.com/maps/place/Casa_de_Carla/@-19.04,-65.25,17z/data=!4m2~x*y';
    expect(splitZone(`Calle Loa 120, ${link}.`)).toEqual({ text: 'Calle Loa 120,  ', link, otherLink: false });
    expect(splitZone('https://maps.app.goo.gl/AbC https://maps.app.goo.gl/Second')).toEqual({ text: '   ', link: 'https://maps.app.goo.gl/AbC', otherLink: true });
    expect(splitZone('mira https://evil.com/x')).toEqual({ text: 'mira  ', link: null, otherLink: true });
  });

  it('"Quitar" leaves the rest of what was written', () => {
    expect(removeLink('Calle Loa 120 https://maps.app.goo.gl/AbC frente al parque', 'https://maps.app.goo.gl/AbC')).toBe('Calle Loa 120 frente al parque');
  });

  it('the current position as a Google Maps link', () => {
    expect(gpsLink({ lat: -19.0478, lng: -65.2596123456, accuracy: 12 })).toBe(
      'https://www.google.com/maps/search/?api=1&query=-19.047800,-65.259612',
    );
  });

  describe('asking the browser', () => {
    const geo = (impl: Geolocation['getCurrentPosition']) => ({ getCurrentPosition: impl }) as unknown as Geolocation;
    const position = { coords: { latitude: -19.04, longitude: -65.25, accuracy: 30 } } as GeolocationPosition;

    it('gives the position', async () => {
      await expectAsync(locate(geo(ok => ok(position)))).toBeResolvedTo({ lat: -19.04, lng: -65.25, accuracy: 30 });
    });

    it('fails without permission or without support', async () => {
      await expectAsync(locate(geo((_ok, fail) => fail!({ code: 1 } as GeolocationPositionError)))).toBeRejected();
      await expectAsync(locate(undefined)).toBeRejected();
      await expectAsync(locate(geo(() => { throw new Error('insecure'); }))).toBeRejected();
    });

    it('fails after 10 s, also when the permission question is left unanswered', fakeAsync(() => {
      let late: PositionCallback | undefined;
      let result = '';
      locate(geo(ok => (late = ok))).then(() => (result = 'ok'), () => (result = 'failed'));
      tick(9_999);
      expect(result).toBe('');
      tick(1);
      expect(result).toBe('failed');
      late!(position);
      tick();
      expect(result).toBe('failed');
    }));
  });
});

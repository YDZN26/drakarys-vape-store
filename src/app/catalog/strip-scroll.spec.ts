import { revealActive, stripScrollTarget } from './strip-scroll';

describe('phone category strip (spec 09, 9.82)', () => {
  describe('stripScrollTarget', () => {
    it('already fully visible: it does not move', () => {
      expect(stripScrollTarget(0, 360, 100, 200)).toBeNull();
    });

    it('cut on the right: it scrolls just enough to show it whole, with the margin', () => {
      expect(stripScrollTarget(0, 360, 300, 420)).toBe(76);
    });

    it('cut on the left: it scrolls back to its start', () => {
      expect(stripScrollTarget(200, 360, 150, 260)).toBe(134);
      expect(stripScrollTarget(200, 360, 10, 80)).toBe(0);
    });

    it('wider than the strip: its start is shown', () => {
      expect(stripScrollTarget(0, 100, 300, 600)).toBe(284);
    });
  });

  describe('revealActive', () => {
    let strip: HTMLElement;

    beforeEach(() => {
      strip = document.createElement('nav');
      strip.style.cssText = 'display:flex;gap:22px;width:360px;overflow-x:auto;white-space:nowrap;padding:0 16px;box-sizing:border-box';
      for (let i = 0; i < 8; i++) {
        const a = document.createElement('a');
        a.textContent = 'Categoría ' + i;
        a.style.cssText = 'flex:none;width:120px;display:block';
        if (i === 6) a.setAttribute('aria-current', 'page');
        strip.appendChild(a);
      }
      document.body.appendChild(strip);
    });

    afterEach(() => strip.remove());

    const media = (reduce: boolean) => ({ matchMedia: () => ({ matches: reduce }) }) as unknown as Window;

    it('scrolls only the strip, never the page, with reduced motion: no animation', () => {
      const pageScroll = window.scrollY;
      const scrollTo: jasmine.Spy = spyOn(strip, 'scrollTo').and.callThrough();
      revealActive(strip, media(true));
      expect(scrollTo).toHaveBeenCalledWith({ left: jasmine.any(Number), behavior: 'auto' });
      const active = strip.querySelector('[aria-current]')!.getBoundingClientRect();
      const box = strip.getBoundingClientRect();
      expect(active.left).toBeGreaterThanOrEqual(box.left);
      expect(active.right).toBeLessThanOrEqual(box.right);
      expect(window.scrollY).toBe(pageScroll);
    });

    it('smooth when motion is allowed', () => {
      const scrollTo: jasmine.Spy = spyOn(strip, 'scrollTo');
      revealActive(strip, media(false));
      expect(scrollTo).toHaveBeenCalledWith({ left: jasmine.any(Number), behavior: 'smooth' });
    });

    it('the active one already visible, or none: nothing moves', () => {
      const scrollTo: jasmine.Spy = spyOn(strip, 'scrollTo');
      strip.querySelector('[aria-current]')!.removeAttribute('aria-current');
      revealActive(strip, media(false));
      strip.children[0].setAttribute('aria-current', 'page');
      revealActive(strip, media(false));
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });
});

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PHOTO_ENV, PHOTO_WAIT_MS, PhotoComponent, PhotoEnv, PhotoFallbackDirective, photoHasPixels, retryAddress } from './photo.component';

/** A small picture drawn here: opaque red, or fully transparent (the empty photo Chromium can keep). */
function picture(opaque: boolean, size = 16): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  if (opaque) {
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#d02030';
    g.fillRect(0, 0, size, size);
  }
  return canvas.toDataURL('image/png');
}

/** Time and "on screen" moved by the test. */
class FakeEnv implements PhotoEnv {
  timers: { at: number; then: () => void; done: boolean }[] = [];
  now = 0;
  visible = new Map<Element, () => void>();
  wait(ms: number, then: () => void): () => void {
    const t = { at: this.now + ms, then, done: false };
    this.timers.push(t);
    return () => (t.done = true);
  }
  onScreen(element: Element, then: () => void): () => void {
    this.visible.set(element, then);
    then();
    return () => this.visible.delete(element);
  }
  advance(ms: number): void {
    this.now += ms;
    for (const t of this.timers) if (!t.done && t.at <= this.now) {
      t.done = true;
      t.then();
    }
  }
  get pending(): number {
    return this.timers.filter(t => !t.done).length;
  }
}

@Component({
  imports: [PhotoComponent, PhotoFallbackDirective],
  template: `
    <app-photo class="box" [src]="src()" [name]="name()" [alt]="alt()" [mark]="mark()" [style.width.px]="size()" [style.height.px]="size()" (shown)="shownCount = shownCount + 1">
      @if (custom()) {
        <span appPhotoFallback class="own-card">Life Pod</span>
      }
    </app-photo>
  `,
})
class HostComponent {
  readonly src = signal<string | null>(null);
  readonly name = signal('Waka Pocket');
  readonly alt = signal('');
  readonly mark = signal(true);
  readonly size = signal(200);
  readonly custom = signal(false);
  shownCount = 0;
}

describe('PhotoComponent (spec 09, 9.86)', () => {
  let fixture: ComponentFixture<HostComponent>;
  let env: FakeEnv;
  const host = () => fixture.componentInstance;
  const el = () => fixture.nativeElement as HTMLElement;
  const photo = () => el().querySelector('app-photo') as HTMLElement;
  const img = () => el().querySelector('app-photo img') as HTMLImageElement | null;

  /** Waits (for real) until the photo has loaded and been checked. */
  async function until(check: () => boolean, ms = 3000): Promise<void> {
    const start = Date.now();
    while (!check()) {
      if (Date.now() - start > ms) throw new Error('timed out');
      await new Promise(r => setTimeout(r, 10));
      fixture.detectChanges();
    }
  }

  beforeEach(() => {
    env = new FakeEnv();
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [{ provide: PHOTO_ENV, useValue: env }] });
    fixture = TestBed.createComponent(HostComponent);
  });

  function render(src: string | null): void {
    host().src.set(src);
    fixture.detectChanges();
  }

  it('a photo that loads covers the color card, with the watermark on top', async () => {
    render(picture(true));
    expect(photo().classList).not.toContain('photo--shown');
    expect(el().querySelector('.photo__card')?.textContent).toBe('Waka Pocket');
    await until(() => photo().classList.contains('photo--shown'));
    expect(host().shownCount).toBe(1);
    expect(env.pending).toBe(0); // nothing left waiting
    const mark = el().querySelector('.photo__mark') as HTMLElement;
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(mark).pointerEvents).toBe('none');
    expect(getComputedStyle(mark).display).not.toBe('none');
    // The card is hidden once the photo is in: no dark corners around it.
    await new Promise(r => setTimeout(r, 300));
    expect(getComputedStyle(el().querySelector('.photo__fallback')!).visibility).toBe('hidden');
  });

  it('a photo already in the browser appears at once, without fading in', async () => {
    const src = picture(true);
    render(src);
    await until(() => photo().classList.contains('photo--shown'));
    expect(photo().classList).toContain('photo--quick');
  });

  it('the image asks for CORS (so its pixels can be checked) and is read only by its alt text', async () => {
    host().alt.set('Waka Pocket Cereza');
    render(picture(true));
    expect(img()!.getAttribute('crossorigin')).toBe('anonymous');
    expect(img()!.getAttribute('loading')).toBe('lazy');
    expect(img()!.getAttribute('alt')).toBe('Waka Pocket Cereza');
    expect(el().querySelector('.photo__fallback')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('a photo that fails is asked for once more; if it fails again the color card stays', () => {
    render('https://example.invalid/a.webp');
    img()!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img()!.getAttribute('src')).toMatch(/^https:\/\/example\.invalid\/a\.webp\?retry=1-/);
    expect(photo().classList).not.toContain('photo--failed');
    img()!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(photo().classList).toContain('photo--failed');
    expect(el().querySelector('.photo__card')?.textContent).toBe('Waka Pocket');
    expect(env.pending).toBe(0);
  });

  it('a photo that takes more than 6 s is asked for again; 6 s more and the color card stays', () => {
    render('https://example.invalid/slow.webp');
    expect(env.pending).toBe(1);
    env.advance(PHOTO_WAIT_MS - 1);
    fixture.detectChanges();
    expect(img()!.getAttribute('src')).toBe('https://example.invalid/slow.webp');
    env.advance(1);
    fixture.detectChanges();
    expect(img()!.getAttribute('src')).toContain('slow.webp?retry=1-');
    expect(env.pending).toBe(1);
    env.advance(PHOTO_WAIT_MS);
    fixture.detectChanges();
    expect(photo().classList).toContain('photo--failed');
    expect(env.pending).toBe(0);
  });

  it('a photo that loads empty (all transparent) is asked for once more', async () => {
    render(picture(false));
    await until(() => (img()!.getAttribute('src') ?? '').includes('retry=1-'));
    expect(photo().classList).not.toContain('photo--shown');
    await until(() => photo().classList.contains('photo--failed'));
  });

  it('pixels are checked: a real photo has some, an empty one has none', async () => {
    const load = async (src: string) => {
      const i = new Image();
      i.src = src;
      await i.decode();
      return photoHasPixels(i);
    };
    expect(await load(picture(true))).toBeTrue();
    expect(await load(picture(false))).toBeFalse();
    expect(await photoHasPixels(new Image())).toBeFalse();
  });

  it('a photo changed in the app keeps the old one on screen until the new one loads', async () => {
    render(picture(true));
    await until(() => photo().classList.contains('photo--shown'));
    const element = img();
    host().src.set(picture(true, 24));
    fixture.detectChanges();
    expect(photo().classList).toContain('photo--shown'); // never the card in between
    expect(img()).toBe(element);
    await until(() => host().shownCount === 2);
    expect(photo().classList).toContain('photo--shown');
  });

  it('a product without a photo shows the color card at once, with no image and no timer', () => {
    render(null);
    expect(img()).toBeNull();
    expect(photo().classList).toContain('photo--failed');
    expect(el().querySelector('.photo__card')?.textContent).toBe('Waka Pocket');
    expect(env.pending).toBe(0);
  });

  it("a page's own color card replaces the default one", () => {
    host().custom.set(true);
    render(null);
    expect(el().querySelector('.own-card')?.textContent).toBe('Life Pod');
    expect(el().querySelector('.photo__card')).toBeNull();
  });

  it('no watermark on photos under 120 px, nor where it is turned off', async () => {
    host().size.set(100);
    render(picture(true));
    await until(() => photo().classList.contains('photo--shown'));
    expect(getComputedStyle(el().querySelector('.photo__mark')!).display).toBe('none');
    host().size.set(200);
    host().mark.set(false);
    fixture.detectChanges();
    expect(el().querySelector('.photo__mark')).toBeNull();
  });

  it('nothing left when the photo goes away', () => {
    render('https://example.invalid/slow.webp');
    expect(env.pending).toBe(1);
    expect(env.visible.size).toBe(1);
    fixture.destroy();
    expect(env.pending).toBe(0);
    expect(env.visible.size).toBe(0);
  });

  it('the second try changes the address so the browser fetches it again', () => {
    expect(retryAddress('https://x.test/a.webp', 0)).toBe('https://x.test/a.webp');
    expect(retryAddress('https://x.test/a.webp', 1)).toMatch(/^https:\/\/x\.test\/a\.webp\?retry=1-[a-z0-9]+$/);
    expect(retryAddress('https://x.test/a.webp?v=2', 1)).toMatch(/\?v=2&retry=1-/);
  });
});

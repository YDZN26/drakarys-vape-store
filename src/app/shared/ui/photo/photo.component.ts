import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  InjectionToken,
  afterNextRender,
  computed,
  contentChild,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

/** Marks the color card a page wants to show instead of the default one. */
@Directive({ selector: '[appPhotoFallback]' })
export class PhotoFallbackDirective {}

/** How long a photo may take before it is asked for once more, and then given up. */
export const PHOTO_WAIT_MS = 6000;
/** A photo that shows within this time appears at once, without fading in. */
const QUICK_MS = 150;

type PhotoState = 'loading' | 'shown' | 'failed';

/** The same address with something added, so the browser fetches and decodes it again. */
export function retryAddress(src: string, attempt: number): string {
  return attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}-${Date.now().toString(36)}`;
}

let canvas: CanvasRenderingContext2D | null | undefined;

/**
 * True when the photo has pixels. Chromium can finish a download, report the photo as
 * loaded and still keep an empty picture for that address (seen over HTTP/3, spec 09,
 * 9.86): drawn small, such a photo is fully transparent; a real one never is.
 */
export async function photoHasPixels(img: HTMLImageElement): Promise<boolean> {
  try {
    await img.decode();
  } catch {
    return false;
  }
  if (!img.naturalWidth) return false;
  if (canvas === undefined) {
    const element = img.ownerDocument.createElement('canvas');
    element.width = element.height = 8;
    canvas = element.getContext('2d', { willReadFrequently: true });
  }
  if (!canvas) return true;
  try {
    canvas.clearRect(0, 0, 8, 8);
    canvas.drawImage(img, 0, 0, 8, 8);
    const data = canvas.getImageData(0, 0, 8, 8).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
    return false;
  } catch {
    // Pixels that cannot be read (a server without CORS): nothing to check.
    return true;
  }
}

/** Time and "on screen" for the photos: real ones here, fake ones in tests. */
export interface PhotoEnv {
  wait(ms: number, then: () => void): () => void;
  onScreen(element: Element, then: () => void): () => void;
}

export const PHOTO_ENV = new InjectionToken<PhotoEnv>('PHOTO_ENV', {
  providedIn: 'root',
  factory: () => ({
    wait: (ms, then) => {
      const id = setTimeout(then, ms);
      return () => clearTimeout(id);
    },
    onScreen: watch,
  }),
});

/** One observer for every photo: tells each one when it comes on screen. */
const watchers = new Map<Element, () => void>();
let observer: IntersectionObserver | null = null;
function watch(element: Element, onScreen: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    onScreen();
    return () => undefined;
  }
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) watchers.get(entry.target)?.();
  });
  watchers.set(element, onScreen);
  observer.observe(element);
  return () => {
    watchers.delete(element);
    observer?.unobserve(element);
  };
}

/**
 * Every product and guide photo (spec 09, 9.86): the color card shows until the photo
 * has really loaded; a photo that fails or takes more than 6 s is asked for once more,
 * and if it still does not show the color card stays. Once it shows, the watermark is
 * drawn on top (never on photos under 120 px). Nothing here is read by screen readers
 * except the photo's own alt text.
 */
@Component({
  selector: 'app-photo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'photo',
    '[class.photo--shown]': 'state() === "shown"',
    '[class.photo--failed]': 'state() === "failed"',
    '[class.photo--quick]': 'quick()',
    '[class.photo--waiting]': '!!src()',
  },
  template: `
    <span class="photo__fallback" aria-hidden="true">
      <ng-content select="[appPhotoFallback]" />
      @if (!customFallback() && name()) {
        <span class="photo__card">{{ name() }}</span>
      }
    </span>
    @if (address(); as url) {
      <span class="photo__frame">
        <span class="photo__box">
          <img
            #img
            crossorigin="anonymous"
            decoding="async"
            [attr.loading]="eager() ? null : 'lazy'"
            [attr.fetchpriority]="priority() ? 'high' : null"
            [attr.alt]="alt()"
            [src]="url"
            (load)="loaded(url)"
            (error)="failed(url)"
          />
          @if (mark()) {
            <span class="photo__mark dk-watermark" aria-hidden="true"></span>
          }
        </span>
      </span>
    }
  `,
  styleUrl: './photo.component.scss',
})
export class PhotoComponent {
  /** The photo's address; null or empty shows the color card. */
  readonly src = input<string | null | undefined>(null);
  readonly alt = input('');
  /** Text of the default color card (pages may give their own with appPhotoFallback). */
  readonly name = input('');
  /** Photos at the top of the page: loaded at once (and first, with priority). */
  readonly eager = input(false);
  readonly priority = input(false);
  /** The watermark; off where one mark covers a group of photos. */
  readonly mark = input(true);
  /** The photo is on screen. */
  readonly shown = output<void>();

  protected readonly customFallback = contentChild(PhotoFallbackDirective);
  private readonly img = viewChild<ElementRef<HTMLImageElement>>('img');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** 0: the address as it is; 1: asked for once more. A new address starts again. */
  private readonly attempt = linkedSignal({ source: this.src, computation: () => 0 });
  protected readonly address = computed(() => {
    const src = this.src();
    return src ? retryAddress(src, this.attempt()) : null;
  });
  /** A new photo from the app keeps the old one on screen until it has loaded. */
  protected readonly state = linkedSignal<string | null | undefined, PhotoState>({
    source: this.src,
    computation: (src, previous) => (!src ? 'failed' : previous?.value === 'shown' ? 'shown' : 'loading'),
  });
  protected readonly quick = signal(false);

  private readonly destroyRef = inject(DestroyRef);
  private readonly env = inject(PHOTO_ENV);
  private started = 0;
  private stopWaiting: (() => void) | null = null;
  private onScreen = false;
  private waitingFor: string | null = null;

  constructor() {
    // A new address (a photo changed in the app, or the second try) gets its own 6 s.
    effect(() => {
      this.address();
      untracked(() => this.arm());
    });
    afterNextRender(() => {
      this.started = performance.now();
      const stop = this.env.onScreen(this.host, () => {
        this.onScreen = true;
        this.arm();
      });
      this.destroyRef.onDestroy(() => {
        stop();
        this.clear();
      });
    });
  }

  /** While a photo is on screen and not shown yet: give it 6 s. */
  private arm(): void {
    const url = this.address();
    if (!this.onScreen || !url || this.waitingFor === url) return;
    if (this.state() === 'shown' && url === this.img()?.nativeElement.getAttribute('data-shown')) return;
    this.clear();
    this.waitingFor = url;
    this.stopWaiting = this.env.wait(PHOTO_WAIT_MS, () => {
      this.stopWaiting = null;
      if (this.address() === url) this.retryOrGiveUp();
    });
  }

  private clear(): void {
    this.stopWaiting?.();
    this.stopWaiting = null;
    this.waitingFor = null;
  }

  protected async loaded(url: string): Promise<void> {
    const img = this.img()?.nativeElement;
    if (!img || url !== this.address()) return;
    const ok = await photoHasPixels(img);
    if (url !== this.address()) return;
    if (!ok) return this.retryOrGiveUp();
    this.clear();
    img.setAttribute('data-shown', url);
    if (this.state() !== 'shown') {
      this.quick.set(performance.now() - this.started < QUICK_MS);
      this.state.set('shown');
    }
    this.shown.emit();
  }

  protected failed(url: string): void {
    if (url === this.address()) this.retryOrGiveUp();
  }

  private retryOrGiveUp(): void {
    this.clear();
    if (this.attempt() === 0 && this.src()) {
      this.attempt.set(1);
      return;
    }
    // Still nothing: the color card stays (a late photo can still show).
    this.state.set('failed');
  }
}

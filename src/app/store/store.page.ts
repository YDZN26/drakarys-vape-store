import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { IonicModule } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { STORE_ADDRESS, STORE_MAPS_URL, storeMapEmbedUrl, whatsappDisplay, whatsappUrl } from '../core/constants/store-info';
import { HeaderComponent } from '../core/header/header.component';
import { LanguageService } from '../core/services/language.service';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { hoursText } from '../core/store-hours/store-closed-notice.component';

/** Questions of "Preguntas frecuentes", in the order of the mockup. */
export const STORE_FAQ = ['order', 'delivery', 'payment', 'minors'] as const;

/**
 * "La tienda" (spec 09, 4.8; mockups InfoWeb / InfoMovil). Address, hours, WhatsApp and
 * Maps come from store-info.ts. The Google map is created only when the visitor gets
 * near it; "Cómo llegar" is a plain link, so it works even if the map does not load.
 */
@Component({
  selector: 'app-store',
  imports: [IonicModule, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent],
  templateUrl: './store.page.html',
  styleUrls: ['./store.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorePage {
  private readonly language = inject(LanguageService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly meta = inject(PageMetaService);

  readonly address = STORE_ADDRESS;
  readonly mapsUrl = STORE_MAPS_URL;
  readonly whatsappUrl = whatsappUrl();
  readonly whatsapp = whatsappDisplay();
  readonly faq = STORE_FAQ;

  private readonly mapSlot = viewChild<ElementRef<HTMLElement>>('mapSlot');
  /** true once the map part is near the screen. */
  readonly showMap = signal(false);

  readonly lang = computed(() => {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  });
  /** "Lunes a sábado, de 10:30 a 21:00" / "Monday to Saturday, 10:30 a.m. to 9:00 p.m.". */
  readonly hours = computed(() => {
    const text = hoursText(this.lang()).replace(/^de /, '');
    return text.charAt(0).toUpperCase() + text.slice(1);
  });
  /** Fixed address from store-info.ts; the language only changes the map labels. */
  readonly mapUrl = computed<SafeResourceUrl>(() => this.sanitizer.bypassSecurityTrustResourceUrl(storeMapEmbedUrl(this.lang())));

  constructor() {
    effect(() => this.meta.set('store'));
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const slot = this.mapSlot()?.nativeElement;
      if (!slot || typeof IntersectionObserver === 'undefined') {
        this.showMap.set(true);
        return;
      }
      const observer = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) {
            this.showMap.set(true);
            observer.disconnect();
          }
        },
        { rootMargin: '300px 0px' },
      );
      observer.observe(slot);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}

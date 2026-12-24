import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { HeaderComponent } from '../core/header/header.component';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { NotFoundContentComponent } from './not-found-content.component';

/** Any unknown address (spec 09, phase 7). Not indexed by search engines. */
@Component({
  selector: 'app-not-found',
  imports: [IonicModule, HeaderComponent, SiteFooterComponent, BottomNavComponent, NotFoundContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-header backHref="/home"></app-header>
    <ion-content class="dk-page not-found-content">
      <div class="dk-page__main">
        <main><app-not-found-content></app-not-found-content></main>
      </div>
      <app-site-footer></app-site-footer>
    </ion-content>
    <app-bottom-nav></app-bottom-nav>
  `,
  styles: `
    ion-content { --background: var(--dk-surface); }
  `,
})
export class NotFoundPage {
  private readonly meta = inject(PageMetaService);

  constructor() {
    effect(() => this.meta.set('notFound', {}, { noindex: true }));
  }
}

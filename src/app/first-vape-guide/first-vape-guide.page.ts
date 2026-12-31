import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { HeaderComponent } from '../core/header/header.component';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { GuideEndComponent } from '../guides/guide-end.component';

/** "Cómo empezar con tu primer vape": the published text with the new article design. */
import { PhotoComponent } from '../shared/ui/photo/photo.component';
@Component({
  selector: 'app-first-vape-guide',
  imports: [IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent, GuideEndComponent, PhotoComponent],
  templateUrl: './first-vape-guide.page.html',
  styleUrls: ['../guides/guide-article.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FirstVapeGuidePage {
  private readonly meta = inject(PageMetaService);

  constructor() {
    effect(() => this.meta.set('guideFirstVape'));
  }
}

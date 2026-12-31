import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { HeaderComponent } from '../core/header/header.component';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { GuideEndComponent } from '../guides/guide-end.component';

/** "Sales o base libre": the published text with the new article design. */
import { PhotoComponent } from '../shared/ui/photo/photo.component';
@Component({
  selector: 'app-salt-vs-freebase-guide',
  imports: [IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent, GuideEndComponent, PhotoComponent],
  templateUrl: './salt-vs-freebase-guide.page.html',
  styleUrls: ['../guides/guide-article.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaltVsFreebaseGuidePage {
  private readonly meta = inject(PageMetaService);

  constructor() {
    effect(() => this.meta.set('guideSaltVsFreebase'));
  }
}

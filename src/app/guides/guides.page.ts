import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { HeaderComponent } from '../core/header/header.component';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { GUIDES } from './guides';

/** "Guías y novedades" (spec 09, 4.9; mockups BlogWeb / BlogMovil): the published guides. */
import { PhotoComponent } from '../shared/ui/photo/photo.component';
@Component({
  selector: 'app-guides',
  imports: [IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent, PhotoComponent],
  templateUrl: './guides.page.html',
  styleUrls: ['./guides.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuidesPage {
  private readonly meta = inject(PageMetaService);
  readonly guides = GUIDES;

  constructor() {
    effect(() => this.meta.set('guides'));
  }
}

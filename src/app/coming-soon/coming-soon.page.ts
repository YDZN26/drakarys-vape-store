import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { HeaderComponent } from '../core/header/header.component';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';

/**
 * Temporary page for the sections built in later phases of spec 09
 * (/promotions, /guides, /store, /finder, /life-pod).
 */
@Component({
  selector: 'app-coming-soon',
  imports: [IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent],
  templateUrl: './coming-soon.page.html',
  styleUrls: ['./coming-soon.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComingSoonPage {
  /** i18n key of the section name, from the route data. */
  readonly sectionKey: string = inject(ActivatedRoute).snapshot.data['sectionKey'] ?? '';
}

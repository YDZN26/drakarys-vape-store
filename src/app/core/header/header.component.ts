import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map, startWith } from 'rxjs';
import { CategoryService } from '../../catalog/services/category.service';
import { CartService } from '../cart/cart.service';
import { whatsappDisplay, whatsappUrl } from '../constants/store-info';
import { LanguageToggleComponent } from '../language-toggle/language-toggle.component';
import { catalogCategoryIdOf } from '../catalog-data/catalog-url';
import { CategoryLinkPipe } from '../pipes/category-link.pipe';
import { CategoryNamePipe } from '../pipes/category-name.pipe';
import { SearchPanelService } from '../search-panel/search-panel.service';

/**
 * Site header (spec 09, phase 1). Phone (up to 1023 px): optional back arrow, logo,
 * EN/ES, search and cart. Computer: logo, search, WhatsApp, EN/ES and cart, plus a
 * row with the categories in the database order and the section links.
 */
@Component({
  selector: 'app-header',
  imports: [IonicModule, RouterLink, TranslatePipe, LanguageToggleComponent, CategoryNamePipe, CategoryLinkPipe],
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly searchPanel = inject(SearchPanelService);

  /** Where the phone back arrow goes when there is no previous page in the app. Hidden if empty. */
  readonly backHref = input<string | null>(null);

  readonly categories = toSignal(inject(CategoryService).getCategories(), { initialValue: [] });
  readonly cartCount = toSignal(inject(CartService).totalItemCount$, { initialValue: 0 });
  readonly searchOpen = this.searchPanel.isOpen;

  readonly whatsappDisplay = whatsappDisplay();
  readonly whatsappUrl = whatsappUrl();

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Category shown in the catalog right now, to mark it in the menu. */
  readonly activeCategoryId = computed(() => {
    const tree = this.router.parseUrl(this.url());
    return tree.queryParams['search'] ? null : catalogCategoryIdOf(tree);
  });

  openSearch(event: Event): void {
    this.searchPanel.open(event.currentTarget as HTMLElement);
  }

  goBack(event: Event): void {
    event.preventDefault();
    const hasPreviousPage = !!this.router.lastSuccessfulNavigation?.previousNavigation;
    if (hasPreviousPage) {
      this.location.back();
    } else {
      void this.router.navigateByUrl(this.backHref() ?? '/home');
    }
  }
}

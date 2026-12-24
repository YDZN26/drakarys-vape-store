import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { StoreClosedBannerComponent } from './store-hours/store-closed-banner/store-closed-banner.component';
import { ProductCardComponent } from '../catalog/components/product-card/product-card.component';
import { SearchBarComponent } from '../catalog/components/search-bar/search-bar.component';
import { CategoryNamePipe } from './pipes/category-name.pipe';
import { ProductNamePipe } from './pipes/product-name.pipe';
import { LanguageToggleComponent } from './language-toggle/language-toggle.component';
import { HeaderComponent } from './header/header.component';
import { SiteFooterComponent } from './site-footer/site-footer.component';
import { BottomNavComponent } from './bottom-nav/bottom-nav.component';

@NgModule({
  declarations: [
    StoreClosedBannerComponent,
    ProductCardComponent,
    SearchBarComponent,
  ],
  // Standalone pieces shared with the module-based pages.
  imports: [CommonModule, IonicModule, TranslateModule, CategoryNamePipe, ProductNamePipe, LanguageToggleComponent, HeaderComponent, SiteFooterComponent, BottomNavComponent],
  exports: [
    StoreClosedBannerComponent,
    ProductCardComponent,
    SearchBarComponent,
    CategoryNamePipe,
    ProductNamePipe,
    LanguageToggleComponent,
    HeaderComponent,
    SiteFooterComponent,
    BottomNavComponent,
    TranslateModule,
  ],
})
export class CoreModule {}

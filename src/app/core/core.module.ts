import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { StoreClosedBannerComponent } from './store-hours/store-closed-banner/store-closed-banner.component';
import { ProductCardComponent } from '../catalog/components/product-card/product-card.component';
import { SearchBarComponent } from '../catalog/components/search-bar/search-bar.component';
import { CategoryNamePipe } from './pipes/category-name.pipe';
import { LanguageToggleComponent } from './language-toggle/language-toggle.component';
import { HeaderComponent } from './header/header.component';

@NgModule({
  declarations: [
    StoreClosedBannerComponent,
    ProductCardComponent,
    SearchBarComponent,
  ],
  // Standalone pieces shared with the module-based pages.
  imports: [CommonModule, IonicModule, TranslateModule, CategoryNamePipe, LanguageToggleComponent, HeaderComponent],
  exports: [
    StoreClosedBannerComponent,
    ProductCardComponent,
    SearchBarComponent,
    CategoryNamePipe,
    LanguageToggleComponent,
    HeaderComponent,
    TranslateModule,
  ],
})
export class CoreModule {}

import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';

import { AgeVerificationModalComponent } from './age-gate/age-verification-modal/age-verification-modal.component';
import { StoreClosedBannerComponent } from './store-hours/store-closed-banner/store-closed-banner.component';
import { ProductCardComponent } from '../catalog/components/product-card/product-card.component';
import { SearchBarComponent } from '../catalog/components/search-bar/search-bar.component';
import { CategoryNamePipe } from './pipes/category-name.pipe';
import { LanguageToggleComponent } from './language-toggle/language-toggle.component';
import { HeaderComponent } from './header/header.component';

@NgModule({
  declarations: [
    AgeVerificationModalComponent,
    StoreClosedBannerComponent,
    ProductCardComponent,
    SearchBarComponent,
    CategoryNamePipe,
    LanguageToggleComponent,
    HeaderComponent,
  ],
  imports: [CommonModule, IonicModule, TranslateModule],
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

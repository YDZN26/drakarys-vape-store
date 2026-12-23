import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { AgeVerificationModalComponent } from './age-verification-modal/age-verification-modal.component';

/** Only what the age check needs, so AppModule stays small. */
@NgModule({
  declarations: [AgeVerificationModalComponent],
  imports: [CommonModule, IonicModule, TranslateModule],
})
export class AgeGateModule {}

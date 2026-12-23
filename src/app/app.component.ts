import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController, Platform } from '@ionic/angular';
import { AgeVerificationService } from './core/age-gate/age-verification.service';
import { AgeVerificationModalComponent } from './core/age-gate/age-verification-modal/age-verification-modal.component';
import { RETURN_URL_PARAM, toSafeInternalUrl } from './core/age-gate/return-url';
import { LanguageService } from './core/services/language.service';
import { WindowRef } from './core/window/window-ref.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  constructor(
    private platform: Platform,
    private modalCtrl: ModalController,
    private ageService: AgeVerificationService,
    private languageService: LanguageService,
    private router: Router,
    private windowRef: WindowRef
  ) {}

  async ngOnInit(): Promise<void> {
    this.languageService.init();
    await this.platform.ready();
    if (!this.ageService.isVerified()) {
      const modal = await this.modalCtrl.create({
        component: AgeVerificationModalComponent,
        backdropDismiss: false,
        cssClass: 'age-gate-modal',
      });
      await modal.present();
      const { data } = await modal.onDidDismiss<{ confirmed?: boolean }>();
      if (data?.confirmed) {
        await this.goToRequestedPage();
      }
    }
  }

  /** After confirming, send the visitor to the page they originally opened (in-app only). */
  private async goToRequestedPage(): Promise<void> {
    const requested = this.router.parseUrl(this.router.url).queryParams[RETURN_URL_PARAM];
    const target = toSafeInternalUrl(requested, this.windowRef.nativeWindow.location.origin);
    if (target) {
      await this.router.navigateByUrl(target, { replaceUrl: true });
    }
  }
}

import { Injectable, inject, signal } from '@angular/core';
import { ModalController, Platform } from '@ionic/angular';
import { AgeVerificationService } from './age-verification.service';
import { AgeVerificationModalComponent } from './age-verification-modal/age-verification-modal.component';

/**
 * Shows the age check once, over whatever page was requested (spec 09, 9.1 and 9.25).
 * Every caller shares the same pending check, so there is never more than one modal.
 */
@Injectable({ providedIn: 'root' })
export class AgeGateService {
  private readonly ageService = inject(AgeVerificationService);
  private readonly modalCtrl = inject(ModalController);
  private readonly platform = inject(Platform);

  /** True while the age check is open: the page behind is made inert. */
  readonly pending = signal(false);

  private waiting: Promise<true> | null = null;

  isVerified(): boolean {
    return this.ageService.isVerified();
  }

  /** Resolves once the visitor confirms. Answering "no" leaves the site, so it never resolves. */
  ensureVerified(): Promise<true> {
    if (this.ageService.isVerified()) {
      return Promise.resolve(true);
    }
    if (!this.waiting) {
      this.pending.set(true);
      this.waiting = this.askUntilConfirmed().finally(() => {
        this.waiting = null;
        this.pending.set(false);
      });
    }
    return this.waiting;
  }

  private async askUntilConfirmed(): Promise<true> {
    await this.platform.ready();
    // The modal cannot be dismissed without an answer; loop defensively in case it is.
    while (!this.ageService.isVerified()) {
      const modal = await this.modalCtrl.create({
        component: AgeVerificationModalComponent,
        backdropDismiss: false,
        keyboardClose: false,
        cssClass: 'age-gate-modal',
      });
      await modal.present();
      await modal.onDidDismiss();
    }
    return true;
  }
}

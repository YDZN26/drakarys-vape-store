import { Component, inject } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { AgeVerificationService } from '../age-verification.service';
import { WindowRef } from '../../window/window-ref.service';

// Declared in AgeGateModule (not CoreModule) so the app shell can open it without
// loading the product and category services into the initial bundle.
@Component({
  selector: 'app-age-verification-modal',
  templateUrl: './age-verification-modal.component.html',
  styleUrls: ['./age-verification-modal.component.scss'],
  standalone: false,
})
export class AgeVerificationModalComponent {
  private readonly modalCtrl = inject(ModalController);
  private readonly ageService = inject(AgeVerificationService);
  private readonly windowRef = inject(WindowRef);

  confirm(): void {
    this.ageService.confirmAge();
    this.modalCtrl.dismiss({ confirmed: true });
  }

  decline(): void {
    this.ageService.declineAge();
    this.windowRef.nativeWindow.location.href = 'https://www.google.com';
  }
}

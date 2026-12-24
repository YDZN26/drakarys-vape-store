import { Component, ElementRef, HostListener, afterNextRender, inject, viewChild } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { AgeVerificationService } from '../age-verification.service';
import { WindowRef } from '../../window/window-ref.service';

// Declared in AgeGateModule so the app shell can open it without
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

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly yes = viewChild.required<ElementRef<HTMLButtonElement>>('yes');
  private readonly no = viewChild.required<ElementRef<HTMLButtonElement>>('no');

  constructor() {
    // The question is read first; the page behind is inert, so nothing else can take the focus.
    afterNextRender(() => this.title().nativeElement.focus({ preventScroll: true }));
  }

  /** Tab and Shift+Tab go round the two answers: the focus never leaves the dialog. */
  @HostListener('keydown', ['$event'])
  keepFocusInside(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const yes = this.yes().nativeElement;
    const no = this.no().nativeElement;
    const active = document.activeElement;
    if (event.shiftKey && (active === yes || active === this.title().nativeElement)) {
      event.preventDefault();
      no.focus();
    } else if (!event.shiftKey && active === no) {
      event.preventDefault();
      yes.focus();
    }
  }

  confirm(): void {
    this.ageService.confirmAge();
    this.modalCtrl.dismiss({ confirmed: true });
  }

  decline(): void {
    this.ageService.declineAge();
    this.windowRef.nativeWindow.location.href = 'https://www.google.com';
  }
}

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IonicModule, ModalController } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { AgeVerificationModalComponent } from './age-verification-modal.component';
import { AgeVerificationService } from '../age-verification.service';
import { WindowRef } from '../../window/window-ref.service';

describe('AgeVerificationModalComponent', () => {
  let component: AgeVerificationModalComponent;
  let fixture: ComponentFixture<AgeVerificationModalComponent>;
  let ageServiceSpy: jasmine.SpyObj<AgeVerificationService>;
  let modalCtrlSpy: jasmine.SpyObj<ModalController>;
  let windowRefStub: { nativeWindow: { location: { href: string } } };

  beforeEach(async () => {
    ageServiceSpy = jasmine.createSpyObj('AgeVerificationService', ['confirmAge', 'declineAge']);
    modalCtrlSpy = jasmine.createSpyObj('ModalController', ['dismiss']);
    modalCtrlSpy.dismiss.and.returnValue(Promise.resolve(true));
    // Plain mock object standing in for WindowRef -- real Chrome makes
    // window.location non-configurable, so it cannot be redefined or
    // spied on directly (Object.defineProperty/spyOnProperty both throw
    // here even with configurable: true). The component gets its window
    // access through the injectable WindowRef instead, so tests just
    // swap that for a fake with a freely mutable location.href.
    windowRefStub = { nativeWindow: { location: { href: '' } } };

    await TestBed.configureTestingModule({
      declarations: [AgeVerificationModalComponent],
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        { provide: AgeVerificationService, useValue: ageServiceSpy },
        { provide: ModalController, useValue: modalCtrlSpy },
        { provide: WindowRef, useValue: windowRefStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AgeVerificationModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('shows the question, the two answers and the nicotine notice (EdadMovil)', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('ageGate.title');
    const buttons = Array.from(el.querySelectorAll('button')).map(b => b.textContent?.trim());
    expect(buttons).toEqual(['ageGate.confirmButton', 'ageGate.declineButton']);
    expect(el.querySelector('.age-gate__note')?.textContent).toContain('ageGate.warning');
  });

  it('the buttons answer yes and no', () => {
    const [yes, no] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    yes.click();
    expect(ageServiceSpy.confirmAge).toHaveBeenCalled();
    no.click();
    expect(ageServiceSpy.declineAge).toHaveBeenCalled();
    expect(windowRefStub.nativeWindow.location.href).toBe('https://www.google.com');
  });

  it('Tab after "No, salir" goes back to "Sí", and Shift+Tab the other way: the focus stays in the dialog', () => {
    const el: HTMLElement = fixture.nativeElement;
    const [yes, no] = Array.from(el.querySelectorAll('button'));
    const focusYes = spyOn(yes, 'focus');
    const focusNo = spyOn(no, 'focus');
    // Which element has the focus is set by hand: Ionic may keep the content hidden in tests.
    const active = spyOnProperty(document, 'activeElement', 'get');
    const tab = (from: HTMLElement, shiftKey = false) => {
      active.and.returnValue(from);
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
      from.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(tab(no)).toBeTrue();
    expect(focusYes).toHaveBeenCalled();
    expect(tab(yes, true)).toBeTrue();
    expect(focusNo).toHaveBeenCalled();
    expect(tab(yes)).toBeFalse(); // the browser moves on to "No, salir"
    expect(tab(no, true)).toBeFalse(); // and back to "Sí"
  });

  it('confirm() calls ageService.confirmAge() and dismisses modal', async () => {
    await component.confirm();
    expect(ageServiceSpy.confirmAge).toHaveBeenCalled();
    expect(modalCtrlSpy.dismiss).toHaveBeenCalledWith({ confirmed: true });
  });

  it('decline() calls ageService.declineAge() and redirects to google.com', () => {
    component.decline();
    expect(ageServiceSpy.declineAge).toHaveBeenCalled();
    expect(windowRefStub.nativeWindow.location.href).toBe('https://www.google.com');
  });

  it('does NOT dismiss the modal on decline', () => {
    component.decline();
    expect(modalCtrlSpy.dismiss).not.toHaveBeenCalled();
  });
});

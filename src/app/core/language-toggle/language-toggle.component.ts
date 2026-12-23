import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LanguageService, SupportedLang } from '../services/language.service';

/**
 * One button that switches to the other language ("EN" while in Spanish, "ES" while
 * in English). LanguageService remembers the choice in this browser.
 */
@Component({
  selector: 'app-language-toggle',
  templateUrl: './language-toggle.component.html',
  styleUrls: ['./language-toggle.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageToggleComponent {
  private readonly languageService = inject(LanguageService);
  private readonly current = toSignal(this.languageService.currentLang$, { initialValue: 'es' as SupportedLang });

  /** The language the button switches to. */
  readonly target = computed<SupportedLang>(() => (this.current() === 'es' ? 'en' : 'es'));
  /** Written in the target language, so a visitor who only reads it understands it. */
  readonly label = computed(() => (this.target() === 'en' ? 'Switch to English' : 'Cambiar a español'));

  toggle(): void {
    this.languageService.setLanguage(this.target());
  }
}

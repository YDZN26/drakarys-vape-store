import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { LanguageService } from './language.service';

export type MetaPage = 'home' | 'promotions' | 'finder' | 'catalog' | 'product' | 'lifePod';

/**
 * Title and description of each page, in the current language (spec 09, 9.70). Pages call
 * `set` inside an effect: it reads the language signals, so it runs again on EN / ES.
 */
@Injectable({ providedIn: 'root' })
export class PageMetaService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  set(page: MetaPage, params: Record<string, string> = {}): void {
    this.language.textVersion();
    this.language.lang();
    const titleKey = `meta.${page}.title`;
    const title = this.translate.instant(titleKey, params);
    // Before the language file arrives instant() returns the key: keep the current title.
    if (title === titleKey) return;
    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: this.translate.instant(`meta.${page}.description`, params) });
  }
}

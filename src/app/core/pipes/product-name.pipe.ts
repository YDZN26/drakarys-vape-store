import { Pipe, PipeTransform, inject } from '@angular/core';
import { localizedProductName } from '../i18n/product-glossary';
import { LanguageService } from '../services/language.service';

/**
 * Product name for the current language (spec 09, 4.9). Spanish shows the name exactly
 * as in the app; English uses the glossary. It changes with EN / ES without reloading
 * (the language is a signal, so OnPush views update too). Translations are cached.
 * Never use it for the WhatsApp order: it always carries the exact name of the app.
 */
@Pipe({ name: 'productName', standalone: true, pure: false })
export class ProductNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(name: string | null | undefined): string {
    return localizedProductName(name ?? '', this.language.lang());
  }
}

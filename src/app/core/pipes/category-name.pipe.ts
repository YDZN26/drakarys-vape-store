import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '../services/language.service';

@Pipe({
  name: 'categoryName',
  pure: false,
})
export class CategoryNamePipe implements PipeTransform {
  private readonly languageService = inject(LanguageService);

  transform(categoryName: string, categoryId: number): string {
    return this.languageService.getCategoryDisplayName(categoryId, categoryName);
  }
}

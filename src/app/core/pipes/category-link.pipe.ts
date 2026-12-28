import { Pipe, PipeTransform } from '@angular/core';
import { categoryPath } from '../catalog-data/category-address';

/**
 * Address of a category for a link: `[routerLink]="category | categoryLink"` (spec 09, 4.2).
 * Takes the category, or its id (enough for the six with a fixed name).
 */
@Pipe({ name: 'categoryLink', standalone: true })
export class CategoryLinkPipe implements PipeTransform {
  transform(category: number | { id: number; name: string } | null | undefined): string {
    if (category === null || category === undefined) return '/catalog';
    return typeof category === 'number' ? categoryPath(category) : categoryPath(category.id, category.name);
  }
}

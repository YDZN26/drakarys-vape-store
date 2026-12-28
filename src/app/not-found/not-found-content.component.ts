import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { SearchPanelService } from '../core/search-panel/search-panel.service';

/**
 * "Esta página no existe" (mockup NoEncontradaMovil): "Ir al inicio" and "Buscar un
 * producto", which opens the search panel. Also used by a product that does not exist.
 */
@Component({
  selector: 'app-not-found-content',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="not-found">
      <svg class="not-found__icon" viewBox="0 0 64 64" width="88" height="88" aria-hidden="true">
        <circle cx="28" cy="28" r="17" fill="none" stroke="currentColor" stroke-width="5" />
        <path d="M41 41l13 13" stroke="currentColor" stroke-width="6" stroke-linecap="round" />
        <path d="M22 22l12 12M34 22L22 34" stroke="currentColor" stroke-width="4" stroke-linecap="round" />
      </svg>
      <h1 class="dk-title not-found__title">{{ titleKey() | translate }}</h1>
      <p class="not-found__text">{{ textKey() | translate }}</p>
      <a class="dk-btn not-found__btn" routerLink="/home">{{ 'notFound.home' | translate }}</a>
      <button type="button" class="dk-btn dk-btn--secondary not-found__btn" (click)="search($event)">{{ 'notFound.search' | translate }}</button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .not-found {
      max-width: 420px; margin: 0 auto; padding: 40px var(--dk-gutter) 48px; box-sizing: border-box;
      display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center;
      font-family: var(--dk-font); color: var(--dk-text);
    }
    .not-found__icon { color: var(--dk-blue); }
    .not-found__title { margin: 0; font-size: 38px; line-height: 1; }
    .not-found__text { margin: 0; color: var(--dk-text-2); }
    .not-found__btn { align-self: stretch; min-height: 50px; }
  `,
})
export class NotFoundContentComponent {
  private readonly searchPanel = inject(SearchPanelService);

  readonly titleKey = input('notFound.title');
  readonly textKey = input('notFound.text');

  search(event: Event): void {
    this.searchPanel.open(event.currentTarget as HTMLElement);
  }
}

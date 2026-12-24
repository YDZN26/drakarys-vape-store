import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

/** Last part of every guide: "¿Todavía con dudas?" with a link to /finder (mockup ArticuloMovil). */
@Component({
  selector: 'app-guide-end',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="guide-end" aria-labelledby="guide-end-title">
      <h2 class="dk-title guide-end__title" id="guide-end-title">{{ 'guides.end.title' | translate }}</h2>
      <p>{{ 'home.finder.text' | translate }}</p>
      <a class="dk-btn guide-end__btn" routerLink="/finder">{{ 'home.finder.button' | translate }}</a>
    </section>
  `,
  styles: `
    :host { display: block; }
    .guide-end {
      background: var(--dk-card); border-radius: 10px; padding: 20px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .guide-end__title { margin: 0; font-size: 28px; line-height: 1.05; }
    p { margin: 0; }
    .guide-end__btn { margin-top: 6px; align-self: flex-start; min-height: 50px; }
  `,
})
export class GuideEndComponent {}

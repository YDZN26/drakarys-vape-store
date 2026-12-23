import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map, startWith } from 'rxjs';
import { CartService } from '../cart/cart.service';

type Section = 'home' | 'catalog' | 'cart' | 'help';

/**
 * Phone navigation bar (Main / CatalogoMovil mockups). Hidden from 1024 px.
 * Not used on Producto and Carrito, which keep their own back arrow (spec 09, 9.22).
 */
@Component({
  selector: 'app-bottom-nav',
  imports: [IonicModule, RouterLink, TranslatePipe],
  templateUrl: './bottom-nav.component.html',
  styleUrls: ['./bottom-nav.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomNavComponent {
  private readonly router = inject(Router);

  readonly cartCount = toSignal(inject(CartService).totalItemCount$, { initialValue: 0 });

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly current = computed<Section | null>(() => {
    const path = this.url().split(/[?#]/)[0];
    if (path === '/home' || path === '/') return 'home';
    if (path.startsWith('/catalog')) return 'catalog';
    if (path.startsWith('/cart')) return 'cart';
    if (path.startsWith('/store')) return 'help';
    return null;
  });
}

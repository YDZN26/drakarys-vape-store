import {
  Component,
  ComponentRef,
  EnvironmentInjector,
  afterNextRender,
  ElementRef,
  HostListener,
  OnInit,
  ViewContainerRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { AgeGateService } from './core/age-gate/age-gate.service';
import { SearchPanelService } from './core/search-panel/search-panel.service';
import { LanguageService } from './core/services/language.service';
import { StaleVersionService } from './core/stale-version/stale-version.service';

/** State of the search panel download (it is not part of the initial bundle). */
type SearchPanelLoad = 'idle' | 'loading' | 'failed' | 'ready';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  private readonly languageService = inject(LanguageService);
  /** The age check itself is opened by ageGuard; the template only makes the page inert. */
  readonly ageGate = inject(AgeGateService);
  readonly searchPanel = inject(SearchPanelService);
  /** Reopens the address if a tab kept from an older version cannot load a page. */
  private readonly staleVersion = inject(StaleVersionService);
  private readonly injector = inject(EnvironmentInjector);

  readonly pageInert = computed(() => this.ageGate.pending() || this.searchPanel.isOpen());

  /** While the panel is downloading, or if the download failed, a small notice takes its place. */
  readonly searchLoad = signal<SearchPanelLoad>('idle');
  readonly showSearchNotice = computed(
    () => this.searchPanel.isOpen() && (this.searchLoad() === 'loading' || this.searchLoad() === 'failed'),
  );

  private readonly searchHost = viewChild('searchHost', { read: ViewContainerRef });
  private readonly searchNotice = viewChild<ElementRef<HTMLElement>>('searchNotice');
  private readonly searchRetryButton = viewChild<ElementRef<HTMLButtonElement>>('searchRetry');
  private readonly searchPanelRef = signal<ComponentRef<unknown> | null>(null);

  constructor() {
    // Live updates (spec 09, 9.85) start after the first page is drawn, downloaded apart so
    // they add nothing to the initial bundle; the service itself waits for the age check.
    afterNextRender(() => void this.startLiveUpdates());

    // The panel (and the product search it needs) is downloaded the first time it opens,
    // so it does not add to the initial bundle. If the download fails (no connection),
    // the next try happens with "Reintentar" or the next time the magnifier is pressed.
    effect(() => {
      const host = this.searchHost();
      if (host && this.searchPanel.isOpen() && this.searchLoad() === 'idle') {
        void this.downloadSearchPanel(host);
      }
    });

    effect(() => {
      if (!this.searchPanel.isOpen() && this.searchLoad() === 'failed') {
        this.searchLoad.set('idle');
      }
    });

    // Focus goes to the notice, and to "Reintentar" when the download failed.
    effect(() => {
      const target = this.searchLoad() === 'failed' ? this.searchRetryButton() : this.searchNotice();
      target?.nativeElement.focus();
    });

    effect(() => {
      const element = this.searchPanelRef()?.location.nativeElement as HTMLElement | undefined;
      element?.toggleAttribute('inert', this.ageGate.pending());
    });
  }

  ngOnInit(): void {
    this.languageService.init();
  }

  retrySearchPanel(): void {
    const host = this.searchHost();
    if (host && this.searchLoad() === 'failed') {
      void this.downloadSearchPanel(host);
    }
  }

  @HostListener('document:keydown.escape')
  closeSearchNotice(): void {
    if (this.showSearchNotice()) {
      this.searchPanel.close();
    }
  }

  private async downloadSearchPanel(host: ViewContainerRef): Promise<void> {
    this.searchLoad.set('loading');
    try {
      this.searchPanelRef.set(await this.loadSearchPanel(host));
      this.searchLoad.set('ready');
    } catch {
      this.searchLoad.set(this.searchPanel.isOpen() ? 'failed' : 'idle');
    }
  }

  protected async startLiveUpdates(): Promise<void> {
    try {
      const { CatalogLiveService } = await import('./core/live/catalog-live.service');
      this.injector.get(CatalogLiveService).start();
    } catch {
      // Without live updates the page works as before.
    }
  }

  protected async loadSearchPanel(host: ViewContainerRef): Promise<ComponentRef<unknown>> {
    const { SearchPanelComponent } = await import('./core/search-panel/search-panel.component');
    return host.createComponent(SearchPanelComponent);
  }
}

import {
  Component,
  ComponentRef,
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
  private readonly searchPanel = inject(SearchPanelService);

  readonly pageInert = computed(() => this.ageGate.pending() || this.searchPanel.isOpen());

  private readonly searchHost = viewChild('searchHost', { read: ViewContainerRef });
  private readonly searchPanelRef = signal<ComponentRef<unknown> | null>(null);
  private searchPanelRequested = false;

  constructor() {
    // The panel (and the product search it needs) is downloaded the first time it opens,
    // so it does not add to the initial bundle.
    effect(() => {
      const host = this.searchHost();
      if (host && this.searchPanel.isOpen() && !this.searchPanelRequested) {
        this.searchPanelRequested = true;
        void this.loadSearchPanel(host).then(ref => this.searchPanelRef.set(ref));
      }
    });

    effect(() => {
      const element = this.searchPanelRef()?.location.nativeElement as HTMLElement | undefined;
      element?.toggleAttribute('inert', this.ageGate.pending());
    });
  }

  ngOnInit(): void {
    this.languageService.init();
  }

  protected async loadSearchPanel(host: ViewContainerRef): Promise<ComponentRef<unknown>> {
    const { SearchPanelComponent } = await import('./core/search-panel/search-panel.component');
    return host.createComponent(SearchPanelComponent);
  }
}

import { Component, OnInit, inject } from '@angular/core';
import { AgeGateService } from './core/age-gate/age-gate.service';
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

  ngOnInit(): void {
    this.languageService.init();
  }
}

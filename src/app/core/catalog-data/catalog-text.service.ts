import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { localizedProductName } from '../i18n/product-glossary';
import { Promotion } from '../pricing/promotion.model';
import { Product } from '../models/product.model';
import { LanguageService } from '../services/language.service';
import { splitName } from './model-grouping';
import { ComboNotice, KitNotice, ModelView, TimedOffer } from './model-view';
import { boliviaDate } from '../pricing/bolivia-date';
import { formatBs } from '../../shared/ui/price/format-bs';

/** "6.000" in Spanish, "6,000" in English. */
export function formatCount(value: number, lang: string): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'en' ? ',' : '.');
}

/** "10" or "12,5" in Spanish, "12.5" in English. */
export function formatPercent(value: number, lang: string): string {
  const text = String(Math.round(value * 100) / 100);
  return lang === 'en' ? text : text.replace('.', ',');
}

/**
 * Short texts of a model for cards, suggestions and results, in the current language.
 * Templates call these methods: they read the language signal, so OnPush views update
 * when EN / ES changes.
 */
@Injectable({ providedIn: 'root' })
export class CatalogTextService {
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  /**
   * Current language. Also reads `textVersion`, so templates and computed values run
   * again when the language file finishes loading (not only when EN / ES is pressed).
   */
  private current(): string {
    this.language.textVersion();
    return this.language.lang();
  }

  /** Any text by key, in the current language (read from templates and computed values). */
  translateKey(key: string, params?: object): string {
    this.current();
    return this.translate.instant(key, params);
  }

  /** "6.000 puffs". */
  puffs(model: ModelView): string | null {
    return model.duration ? this.translate.instant('catalog.puffs', { count: formatCount(model.duration, this.current()) }) : null;
  }

  /** "3 sabores", "1 color", "4 opciones"; null for a model without variants. */
  variants(model: ModelView): string | null {
    this.current();
    if (!model.variantCount) return null;
    const amount = model.variantCount === 1 ? 'one' : 'many';
    return this.translate.instant(`catalog.variants.${model.variantWord}.${amount}`, { count: model.variantCount });
  }

  /** "6.000 puffs, 3 sabores". */
  info(model: ModelView): string {
    this.current();
    return [this.puffs(model), this.variants(model)].filter(Boolean).join(', ');
  }

  /** "En kit con batería: Bs. 335", "En kit con cartucho: Bs. 335" or "En kit: Bs. 335". */
  kitNotice(kit: KitNotice): string {
    const lang = this.current();
    const key = `catalog.kitWith.${kit.with ?? 'none'}`;
    return this.translate.instant(key, { price: formatBs(kit.price, lang === 'en' ? 'en' : 'es') });
  }

  /** "En combo: Bs. 60 menos", "En combo: 10% menos" or "En combo: baja a Bs. 92,50". */
  comboNotice(combo: Pick<ComboNotice, 'says' | 'value'>): string {
    const lang = this.current() === 'en' ? 'en' : 'es';
    if (combo.says === 'percent') return this.translate.instant('combo.notice.percent', { percent: formatPercent(combo.value, lang) });
    const key = combo.says === 'lowered' ? 'combo.notice.lowered' : 'combo.notice.amount';
    return this.translate.instant(key, { price: formatBs(combo.value, lang) });
  }

  /**
   * How a combo lowers the price: "Bs. 60 menos", "10% menos", or for each group that
   * goes down "Sale Vaplucky 5ml: baja a Bs. 12,50" / "…: 50% menos".
   */
  comboDiscount(combo: Pick<Promotion, 'mode' | 'value' | 'groups'>): string {
    const lang = this.current() === 'en' ? 'en' : 'es';
    if (combo.mode === 'amount') return this.translate.instant('combo.discount.amount', { price: formatBs(combo.value ?? 0, lang) });
    if (combo.mode === 'percent') return this.translate.instant('combo.discount.percent', { percent: formatPercent(combo.value ?? 0, lang) });
    return [...combo.groups]
      .sort((a, b) => a.order - b.order || a.id - b.id)
      .filter(g => g.discount)
      .map(g => {
        const group = localizedProductName(g.name, lang);
        return g.discount!.mode === 'fixed'
          ? this.translate.instant('combo.discount.groupTo', { group, price: formatBs(g.discount!.value, lang) })
          : this.translate.instant('combo.discount.groupPercent', { group, percent: formatPercent(g.discount!.value, lang) });
      })
      .join(' · ');
  }

  /** "Promo Navideña, hasta el 31 de diciembre": the same text everywhere the offer shows (9.66). */
  offerUntil(offer: TimedOffer): string {
    const lang = this.current() === 'en' ? 'en' : 'es';
    return this.translate.instant('offer.until', { name: offer.name, date: boliviaDate(offer.end, lang) });
  }

  /** The variant part of a product name, in the current language ("Strawberry"). */
  variantName(product: Product): string | null {
    return splitName(localizedProductName(product.name, this.current())).variant;
  }

  /** "Grape Ice, Grape y 3 más": the flavors a search matched. */
  matched(products: readonly Product[]): string {
    const names = products.map(p => this.variantName(p)).filter((n): n is string => !!n);
    const shown = names.slice(0, 2).join(', ');
    return names.length > 2 ? this.translate.instant('search.andMore', { list: shown, count: names.length - 2 }) : shown;
  }
}

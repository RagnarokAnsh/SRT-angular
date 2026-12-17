import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { CatalogText } from '@core/catalog/catalog-text';
import { LanguageService } from '@core/i18n/language';
import type { Competency, Domain } from '@core/models/competency';
import type { Level } from '@core/models/level';
import { NotifyService } from '@core/notify/notify';
import { type IsoDate, ageOn, formatAgeCompact, formatIsoDate, toIsoDate } from '@core/util/dates';

import { standingKey } from './level-bar';
import { type Sheet, downloadSheets } from './report';
import type { CompetencyResult, Standing } from './rules';

/** Text for the READY pages and their Excel reports, in the current language. */
@Injectable({ providedIn: 'root' })
export class ReadyText {
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly catalog = inject(CatalogText);
  private readonly notify = inject(NotifyService);

  /** Read it in a computed() so the text follows the language. */
  readonly lang = this.language.current;

  readonly t = (key: string, params?: Record<string, unknown>): string => {
    return this.transloco.translate(key, params);
  };

  readonly date = (iso: IsoDate | null): string => {
    return iso ? formatIsoDate(iso, this.language.locale(), 'medium') : '';
  };

  readonly competency = (competency: Competency): string => {
    return this.catalog.competencyName(competency);
  };

  readonly domain = (domain: Domain): string => {
    return this.catalog.domainName(domain);
  };

  readonly level = (level: Standing | Level | null): string => {
    return level ? this.t(standingKey(level)) : this.t('ready.notAssessed');
  };

  readonly gender = (gender: string | null): string => {
    return gender === 'Boy' || gender === 'Girl' ? this.t(`ready.gender.${gender}`) : '';
  };

  readonly age = (dateOfBirth: IsoDate | null, today: IsoDate): string => {
    const age = dateOfBirth ? ageOn(dateOfBirth, today) : null;
    return age ? formatAgeCompact(age) : '';
  };

  /** Why a competency needs help: "Went down from Advancing to Beginning", "At Beginning". */
  readonly reason = (result: CompetencyResult): string => {
    if (result.help === 'drop') {
      return this.t('ready.reason.drop', {
        from: this.level(result.previous),
        to: this.level(result.latest),
      });
    }
    return result.help === 'beginning'
      ? this.t(result.marks.length > 1 ? 'ready.reason.stillBeginning' : 'ready.reason.beginning')
      : '';
  };

  /** "Beginning → School Ready", or the one level after a single assessment. */
  readonly journey = (result: CompetencyResult): string => {
    if (!result.latest) return this.t('ready.notAssessed');
    return result.marks.length > 1
      ? `${this.level(result.first)} → ${this.level(result.latest)}`
      : this.level(result.latest);
  };

  async download(sheets: Sheet[], label: string): Promise<void> {
    try {
      await downloadSheets(sheets, label, toIsoDate());
      this.notify.success('ready.report.done');
    } catch (error) {
      console.error(error);
      this.notify.errorKey('ready.report.failed');
    }
  }
}

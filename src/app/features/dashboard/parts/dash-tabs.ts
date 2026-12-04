import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export interface DashTab {
  id: string;
  label: string;
  icon: string;
  /** A count that needs attention, shown on the tab. */
  badge?: number | null;
}

/**
 * The dashboard's sections as tabs, one screen each instead of one long page. Stays under the
 * top bar while the page scrolls. Arrow keys move between tabs.
 */
@Component({
  selector: 'app-dash-tabs',
  imports: [MatIconModule],
  template: `
    <div
      class="tabs"
      role="tablist"
      [attr.aria-label]="label()"
      [class.tabs--many]="tabs().length > 3"
    >
      @for (tab of tabs(); track tab.id; let i = $index) {
        <button
          type="button"
          role="tab"
          class="tab"
          [id]="idPrefix() + tab.id"
          [attr.aria-selected]="tab.id === value()"
          [attr.aria-controls]="panelId()"
          [attr.tabindex]="tab.id === value() ? 0 : -1"
          (click)="picked.emit(tab.id)"
          (keydown)="key($event, i)"
        >
          <mat-icon class="tab__icon" [svgIcon]="tab.icon" aria-hidden="true" />
          <span class="tab__label">{{ tab.label }}</span>
          @if (tab.badge) {
            <span class="tab__badge">{{ tab.badge }}</span>
          }
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      position: sticky;
      top: calc(var(--top-bar-height) + env(safe-area-inset-top));
      z-index: 5;
      display: block;
      margin-inline: calc(var(--page-gutter) * -1);
      padding: var(--space-2) var(--page-gutter);
      background: var(--color-bg);
    }
    // Each tab is a raised button (a darker bottom edge and a shadow) so it looks tappable;
    // the open one is filled and pressed in.
    .tabs {
      display: flex;
      gap: var(--space-2);
      padding-bottom: 3px;
    }
    // Each tab is a size container: a narrow one moves its count out of the label's way.
    .tab {
      position: relative;
      container-type: inline-size;
      display: inline-flex;
      flex: 1 1 0;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-width: 0;
      min-height: 44px;
      padding: 0 var(--space-2);
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow:
        0 3px 0 var(--color-border-strong),
        0 4px 10px rgb(55 65 81 / 12%);
      color: var(--color-text-strong);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: 700;
      cursor: pointer;
      transition:
        transform 0.08s,
        box-shadow 0.08s;

      &:hover {
        background: var(--color-surface-muted);
      }
      &:active {
        transform: translateY(2px);
        box-shadow: 0 1px 0 var(--color-border-strong);
      }
      &:focus-visible {
        outline: 3px solid var(--color-primary);
        outline-offset: 2px;
      }
      &[aria-selected='true'] {
        transform: translateY(2px);
        border-color: var(--color-primary-stronger);
        background: var(--color-primary-strong);
        box-shadow:
          0 1px 0 var(--color-primary-stronger),
          inset 0 2px 4px rgb(0 0 0 / 22%);
        color: #fff;
      }
    }
    .tab__icon {
      flex: none;
      width: 18px;
      height: 18px;

      // Small phones: the label needs the room.
      @media (max-width: 419.98px) {
        display: none;
      }
    }
    .tab__label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    // Four tabs on a phone: the icon above the label, so every label fits.
    .tabs--many .tab__icon {
      display: inline-block;
    }
    .tabs--many .tab {
      flex-direction: column;
      gap: 0;
      min-height: 48px;
      font-size: var(--text-xs);
    }
    .tab__badge {
      flex: none;
      min-width: 20px;
      padding: 0 5px;
      border-radius: var(--radius-pill);
      background: var(--color-danger);
      color: #fff;
      box-shadow: 0 0 0 2px var(--color-surface);
      font-size: 0.7rem;
      font-variant-numeric: tabular-nums;
      line-height: 18px;
      text-align: center;
    }
    .tabs--many .tab__badge {
      position: absolute;
      top: 2px;
      inset-inline-end: 6px;
    }
    // A narrow tab (the smallest phones, or large text): the count sits on the tab's corner,
    // so the label isn't cut short ("Child…").
    @container (max-width: 5.25rem) {
      .tabs:not(.tabs--many) .tab__badge {
        position: absolute;
        top: -8px;
        inset-inline-end: -6px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashTabs {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly tabs = input.required<DashTab[]>();
  readonly value = input.required<string>();
  readonly label = input('');
  /** The id of the panel the tabs control, and a prefix for the tabs' own ids. */
  readonly panelId = input('dashboard-panel');
  readonly idPrefix = input('dashboard-tab-');
  readonly picked = output<string>();

  protected key(event: KeyboardEvent, index: number): void {
    const tabs = this.tabs();
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    this.picked.emit(next.id);
    this.host.nativeElement
      .querySelector<HTMLElement>(`#${CSS.escape(this.idPrefix() + next.id)}`)
      ?.focus();
  }
}

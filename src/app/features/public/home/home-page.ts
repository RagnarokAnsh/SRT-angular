import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { ROUTE_ROLES } from '@core/auth/roles';
import { SessionStore } from '@core/auth/session';

import { ReadinessWheel } from './readiness-wheel';

/** The public home page: the introduction, the readiness wheel and the information card. */
@Component({
  selector: 'app-home-page',
  imports: [MatIconModule, RouterLink, TranslocoPipe, ReadinessWheel],
  template: `
    <img
      src="assets/images/home_background_v.png"
      alt=""
      aria-hidden="true"
      class="home__background"
    />

    <div class="page home">
      <!-- Decorative paper plane -->
      <img
        src="assets/images/paper_plane_trail.svg"
        alt=""
        aria-hidden="true"
        class="home__plane"
      />

      <!-- Hero content -->
      <section class="home__intro">
        <p class="home__eyebrow">
          <span class="home__eyebrow-line"></span>
          {{ 'home.eyebrow' | transloco }}
        </p>

        <h1 class="home__title">
          {{ 'home.titleBefore' | transloco }}
          <span class="title-highlight">
            {{ 'home.titleHighlight' | transloco }}
          </span>
          {{ 'home.titleAfter' | transloco }}
        </h1>

        <p class="home__lead">
          {{ 'home.intro' | transloco }}
        </p>
        <!-- To the domains; visitors sign in first and are then taken there. -->
        @if (linked()) {
          <a
            class="explore-btn"
            [routerLink]="signedIn() ? '/competencies' : '/login'"
            [queryParams]="signedIn() ? null : { returnUrl: '/competencies' }"
          >
            {{ 'home.explore' | transloco }}
            <mat-icon svgIcon="arrow-right" aria-hidden="true" />
          </a>
        }
      </section>

      <section class="home__visual">
        <img src="assets/images/dashed_orbit.svg" alt="" aria-hidden="true" class="home__orbit" />

        <app-readiness-wheel [linked]="linked()" />
      </section>

      <!-- Informational card with decorative children -->
      <section class="home__closing">
        <div class="home__children" aria-hidden="true">
          <img
            src="assets/images/school-ready-children.png"
            alt=""
            class="home__child ready_children"
          />
        </div>

        <div class="home__closing-content">
          <div class="home__closing-icon" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none">
              <path
                d="M24 15C18 10 11 10 6 12v24c5-2 12-2 18 3V15Z"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linejoin="round"
              />
              <path
                d="M24 15c6-5 13-5 18-3v24c-5-2-12-2-18 3"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linejoin="round"
              />
              <path
                d="M12 18h7M12 24h7M29 18h7M29 24h7"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </div>

          <p>{{ 'home.closing' | transloco }}</p>
        </div>
      </section>
    </div>
  `,
  styles: `
    @use 'mixins' as *;

    // Down to the footer, so the background fills a screen taller than the page.
    :host {
      position: relative;
      isolation: isolate;
      display: block;
      flex: 1 0 auto;
      overflow-x: clip;

      background:
        radial-gradient(90% 60% at 100% 0%, var(--color-primary-softer) 0%, transparent 60%),
        radial-gradient(70% 50% at 0% 40%, var(--color-secondary-soft) 0%, transparent 55%);
    }

    .home__background {
      position: absolute;
      inset: 0;
      z-index: 0;

      width: 100%;
      height: 100%;

      object-fit: cover;
      object-position: center bottom;

      pointer-events: none;
      user-select: none;
    }

    .page.home {
      position: relative;
      z-index: 1;
    }

    .home {
      position: relative;
      display: grid;
      grid-template-areas:
        'intro'
        'visual'
        'closing';
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-6);
      padding-block: var(--space-8) 5rem;
    }

    .home__intro {
      display: flex;
      flex-direction: column;
      grid-area: intro;
      position: relative;
      z-index: 1;
      max-width: 680px;
    }

    .home__eyebrow {
      display: flex;
      align-items: center;
      gap: 0.8rem;
      margin: 0 0 1.25rem;
      color: #777da5;
      font-size: 0.78rem;
      font-weight: 750;
      letter-spacing: 0.09em;
      line-height: 1.5;
      text-transform: uppercase;
    }

    .home__eyebrow-line {
      flex: 0 0 38px;
      height: 2px;
      border-radius: 99px;
      background: #ff684d;
    }

    .home__title {
      max-width: 700px;
      margin: 0 0 1.25rem;
      color: #202b3b;
      font-size: clamp(2rem, 1.4rem + 2vw, 3rem);
      font-weight: 800;
      line-height: 1.04;
      letter-spacing: -0.045em;
    }

    .title-highlight {
      display: inline-block;
      padding: 0.025em 0.17em 0.08em;
      border-radius: 0.14em;
      background: #ff482f;
      color: #fff;
      letter-spacing: -0.035em;
      white-space: nowrap;
    }

    .home__lead {
      max-width: 62ch;
      margin: 0;
      color: #46536a;
      font-size: clamp(0.98rem, 1.15vw, 1.05rem);
      line-height: 1.45;
    }

    .explore-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 48px;
      margin-top: var(--space-5);
      margin-left: auto;
      padding: 0.75rem 1.5rem;
      border-radius: var(--radius-pill);
      background: #ff482f;
      box-shadow: 0 8px 20px rgb(255 72 47 / 32%);
      color: #fff;
      font-size: 1rem;
      font-weight: 700;
      text-decoration: none;
      transition:
        transform 0.15s,
        box-shadow 0.15s,
        background-color 0.15s;

      mat-icon {
        width: 20px;
        height: 20px;
        transition: transform 0.15s;
      }

      &:hover {
        background: #e63a22;
        box-shadow: 0 12px 26px rgb(255 72 47 / 40%);
        transform: translateY(-2px);

        mat-icon {
          transform: translateX(3px);
        }
      }

      &:active {
        box-shadow: 0 4px 12px rgb(255 72 47 / 30%);
        transform: translateY(0);
      }

      &:focus-visible {
        outline: 3px solid var(--color-focus);
        outline-offset: 3px;
      }
    }

    .home__visual {
      grid-area: visual;
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 0;
      padding: 0.5rem;
    }

    .home__visual app-readiness-wheel {
      position: relative;
      z-index: 1;
      display: block;
      width: 100%;
      max-width: 590px;
    }

    // Centred on the wheel. Beside the text (md and up) the wheel keeps to its column's end,
    // so the orbit shifts with it.
    .home__orbit {
      --orbit-shift: -50%;

      position: absolute;
      z-index: 0;
      top: 50%;
      left: 50%;

      width: 110%;
      max-width: 690px;
      height: auto;

      transform: translate(var(--orbit-shift), -50%);
      transform-origin: center center;

      animation: home-orbit-rotate 40s linear infinite;

      filter: drop-shadow(0 4px 8px rgb(100 90 150 / 14%))
        drop-shadow(0 1px 2px rgb(255 255 255 / 45%));

      pointer-events: none;
      opacity: 0.95;
      will-change: transform;
    }

    @keyframes home-orbit-rotate {
      from {
        transform: translate(var(--orbit-shift), -50%) rotate(0deg);
      }

      to {
        transform: translate(var(--orbit-shift), -50%) rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .home__orbit {
        animation: none;
        will-change: auto;
      }
    }

    .home__plane {
      position: absolute;
      z-index: 0;
      top: 1rem;
      left: 38%;
      width: clamp(150px, 23vw, 320px);
      height: auto;
      pointer-events: none;
      opacity: 0.95;
    }

    .home__closing {
      grid-area: closing;
      position: relative;
      z-index: 2;
      margin-top: 5.5rem;
    }

    .home__closing-content {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 1.5rem;
      min-height: 130px;
      padding: 1.5rem 2rem;
      border: 1px solid rgb(255 255 255 / 85%);
      border-radius: 2rem;
      background: rgb(255 255 255 / 76%);
      box-shadow: 0 12px 36px rgb(69 68 135 / 8%);
      backdrop-filter: blur(12px);
    }

    .home__closing-icon {
      display: grid;
      flex: 0 0 76px;
      width: 76px;
      height: 76px;
      place-items: center;
      border-radius: 50%;
      background: #eeecff;
      color: #7565f5;
    }

    .home__closing-icon svg {
      width: 43px;
      height: 43px;
    }

    .home__closing-content p {
      max-width: 115ch;
      margin: 0;
      color: #34365f;
      font-size: 1rem;
      line-height: 1.8;
    }

    .home__children {
      position: absolute;
      z-index: 1;
      bottom: calc(100% - 2.5rem);
      left: 0.25rem;
      display: flex;
      align-items: flex-end;
      gap: 0;
      width: min(748px, 65%);
      pointer-events: none;
    }

    .home__child {
      display: block;
      width: 70%;
      height: auto;
      object-fit: contain;
      object-position: bottom;
    }

    // Reaches 5rem past the content's left edge where the page has room for it (wide screens),
    // less on laptops, so the children are never cut off at the window edge.
    .ready_children {
      transform: translate(clamp(-5rem, calc((1200px - 100vw) / 2 - 1rem), 0px), 7.25rem);
      width: 60%;
      height: auto;
      object-fit: contain;
      object-position: bottom;
    }

    .home__child--boy {
      transform: translateY(0.25rem);
    }

    .home__child--girl {
      margin-left: -1.5rem;
      transform: translateY(0.5rem);
    }

    .home__leaves {
      position: absolute;
      z-index: 0;
      bottom: 0;
      width: clamp(120px, 19vw, 250px);
      height: auto;
      pointer-events: none;
      opacity: 0.9;
    }

    .home__leaves--left {
      left: 0;
      transform: translateX(-10%);
    }

    .home__leaves--right {
      right: 0;
      transform: scaleX(-1) translateX(-10%);
    }

    @include up(md) {
      .home {
        grid-template-columns: minmax(0, 1fr) minmax(0, 0.98fr);
        grid-template-areas:
          'intro visual'
          'closing closing';
        align-items: center;
        column-gap: clamp(2rem, 4vw, 4.5rem);
        row-gap: 1rem;
        padding-block: clamp(2rem, 5vw, 1.5rem) 6rem;
      }

      .home__intro {
        align-self: self-start;
      }

      .home__visual {
        align-self: center;
        padding: 0.75rem;
      }

      .home__orbit {
        --orbit-shift: -41%;
      }

      .home__plane {
        top: 4.5rem;
        left: 40%;
      }

      .home__closing {
        margin-top: 6rem;
      }

      .home__closing-content {
        padding: 1.5rem 2rem;
      }

      .home__children {
        width: min(748px, 66%);
      }
    }

    @include up(lg) {
      .home {
        column-gap: clamp(2rem, 5vw, 1.5rem);
        padding-block: 4.5rem 4.75rem;
      }

      .home__title {
        font-size: clamp(2rem, 1.4rem + 2vw, 3rem);
      }

      .home__closing-content {
        min-height: 150px;
        padding-inline: 2.25rem;
      }

      .home__closing-content p {
        font-size: 1.03rem;
      }
    }

    @media (max-width: 767px) {
      .home {
        gap: 2rem;
        padding-block: 2.5rem 4rem;
      }

      .home__eyebrow {
        font-size: 0.68rem;
      }

      .home__title {
        font-size: clamp(2rem, 1.4rem + 2vw, 3rem);
      }

      .home__lead {
        line-height: 1.75;
      }

      .home__visual {
        width: 100%;
        max-width: 540px;
        margin-inline: auto;
      }

      // Just outside the wheel's edge.
      .home__orbit {
        width: 118%;
      }

      .home__plane {
        top: 0.25rem;
        right: 0;
        left: auto;
        width: 96px;
        opacity: 0.7;
      }

      .explore-btn {
        width: 100%;
        justify-content: center;
      }

      .home__closing {
        margin-top: 5rem;
      }

      .home__closing-content {
        align-items: flex-start;
        gap: 1rem;
        padding: 1.25rem;
        border-radius: 1.5rem;
      }

      .home__closing-icon {
        flex-basis: 48px;
        width: 48px;
        height: 48px;
      }

      .home__closing-icon svg {
        width: 30px;
        height: 30px;
      }

      .home__closing-content p {
        font-size: 0.9rem;
        line-height: 1.75;
      }

      .home__children {
        bottom: calc(100% - 1.25rem);
        left: 0;
        width: min(748px, 66%);
      }

      .home__child--girl {
        margin-left: -1rem;
      }

      .home__leaves {
        width: 110px;
      }

      .home__leaves--left {
        left: -4rem;
      }

      .home__leaves--right {
        right: -4rem;
      }
    }

    @include down(md) {
      .home__closing {
        margin-top: 0;
      }

      .home__children {
        position: relative;
        bottom: auto;
        left: auto;
        justify-content: center;
        width: min(380px, 85%);
        margin: 0 auto -1.5rem;
      }

      .ready_children {
        width: 100%;
        transform: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .home__background,
      .home__orbit,
      .home__plane,
      .home__children,
      .home__leaves {
        scroll-behavior: auto;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  private readonly session = inject(SessionStore);

  /**
   * The wheel opens domain and competency pages for workers and admins, and for visitors
   * (who sign in first). Other roles can still use it for explanations.
   */
  protected readonly signedIn = this.session.isAuthenticated;
  protected readonly linked = computed(
    () => !this.session.isAuthenticated() || this.session.hasAnyRole(...ROUTE_ROLES.competencies),
  );
}

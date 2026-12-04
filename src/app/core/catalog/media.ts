import type { LanguageCode } from '@core/i18n/languages';

import { FRAMEWORK } from './framework';

const KNOWN = new Set(FRAMEWORK.flatMap((domain) => domain.competencies));

export interface ActivityVideo {
  src: string;
  poster: string;
}

/** True for competencies the app has pictures and translations for. */
export function isKnownCompetency(slug: string): boolean {
  return KNOWN.has(slug);
}

export function competencyImage(slug: string): string | null {
  return KNOWN.has(slug) ? `assets/images/competencies/${slug}.webp` : null;
}

export function competencyThumbnail(slug: string): string | null {
  return KNOWN.has(slug) ? `assets/images/competencies/thumbs/${slug}.webp` : null;
}

/** Folder of the "learning process" pictures for each language. */
const LEARNING_PROCESS_DIR: Record<LanguageCode, string> = {
  en: 'English',
  hi: 'Hindi',
  as: 'Assamese',
};

/** The competency's four levels as one picture (a staircase) in the given language. */
export function learningProcessImage(slug: string, language: LanguageCode): string | null {
  return KNOWN.has(slug)
    ? `assets/images/details/${LEARNING_PROCESS_DIR[language]}/${slug}.png`
    : null;
}

/** Folder of the activity videos, one sub-folder per competency (the space is URL-encoded). */
const VIDEO_DIR = 'assets/videos/SRC%20Videos';

/** Activity videos per competency slug, as `<folder>/<file>` inside VIDEO_DIR. */
const VIDEOS: Record<string, readonly string[]> = {
  classification: ['classification/Video2'],
  patterns: ['patterns/Video3'],
  'number-concept': ['number-concept/Video4'],
  seriation: ['seriation/Video1'],
  'vocabulary-and-expression': ['vocabulary-expression/Video9'],
  'listening-comprehension': ['listening/Video11'],
  'emergent-reading--book-handling': ['emergent-reading/Video10'],
  'emergent-writing': ['emergent-writing/Video7'],
  'gross-motor-development': ['gross-motor/Video6'],
  'fine-motor-development': ['fine-motor/Video5', 'fine-motor/Video8'],
  interaction: ['interaction/Video13'],
  'sharing-with-others': ['sharing/Video15'],
  'emotional-expression-and-regulation': ['emotional-expression/Video14'],
  initiative: ['initiative/Video16'],
  'task-persistence': ['task-persistence/Video17'],
  'creative-expression': ['creative-expression/Video18'],
  imagination: ['imagination/Video12'],
};

/**
 * The competency's activity videos, each with a poster (a frame from the video, so the page
 * doesn't download the video until it is played). None for competencies the app doesn't know.
 */
export function activityVideos(slug: string): ActivityVideo[] {
  return (VIDEOS[slug] ?? []).map((name) => ({
    src: `${VIDEO_DIR}/${name}.mp4`,
    poster: `${VIDEO_DIR}/${name}-poster.webp`,
  }));
}

/** Gross and fine motor assessments also record height and weight. */
export function needsMeasurements(competency: { id: number; slug: string }): boolean {
  return (
    competency.slug === 'gross-motor-development' ||
    competency.slug === 'fine-motor-development' ||
    competency.id === 10 ||
    competency.id === 11
  );
}

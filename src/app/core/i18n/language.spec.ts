import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type Translation, type TranslocoLoader, provideTransloco } from '@jsverse/transloco';

import { LANGUAGE_STORAGE_KEY, LanguageService } from './language';
import { LANGUAGES, isOfferedLanguage } from './languages';

/** Each language answers with its text, fails, or waits until released. */
const answers: Record<string, () => Promise<Translation>> = {};

@Injectable()
class FakeLoader implements TranslocoLoader {
  getTranslation(lang: string): Promise<Translation> {
    return answers[lang]();
  }
}

const english = () => Promise.resolve({ hello: 'Hello' });
const assamese = () => Promise.resolve({ hello: 'নমস্কাৰ' });
const failing = () => Promise.reject(new Error('Failed to fetch dynamically imported module'));

function setup(browserLanguages: string[] = ['en-IN']) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(browserLanguages);
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({
        config: {
          availableLangs: LANGUAGES.map((language) => language.code),
          defaultLang: 'en',
          fallbackLang: 'en',
          missingHandler: { useFallbackTranslation: true, logMissingKey: false },
        },
        loader: FakeLoader,
      }),
    ],
  });
  return TestBed.inject(LanguageService);
}

describe('LanguageService', () => {
  beforeEach(() => {
    localStorage.clear();
    answers['en'] = english;
    answers['hi'] = assamese;
    answers['as'] = assamese;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it("starts in the first of the browser's languages that the app has", async () => {
    const service = setup(['en-IN', 'as-IN']);
    await service.init();
    expect(service.current()).toBe('en');

    TestBed.resetTestingModule();
    const assameseFirst = setup(['as-IN', 'en']);
    await assameseFirst.init();
    expect(assameseFirst.current()).toBe('as');
    expect(document.documentElement.lang).toBe('as');
  });

  it('a saved choice wins over the browser', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'as');
    const service = setup(['en-IN']);
    await service.init();
    expect(service.current()).toBe('as');
  });

  const switchedOff = LANGUAGES.map((language) => language.code).filter(
    (code) => !isOfferedLanguage(code),
  );
  for (const code of switchedOff) {
    it(`never uses ${code}, which is switched off`, async () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      const service = setup([code, 'en-IN']);
      await service.init();
      expect(service.current()).toBe('en');
      expect(await service.use(code)).toBe(false);
      expect(service.current()).toBe('en');
      expect(service.languages.map((language) => language.code)).not.toContain(code);
    });
  }

  it("falls back to English when Assamese can't be loaded at start, instead of showing English as Assamese", async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'as');
    answers['as'] = failing;
    const service = setup();
    await service.init();
    expect(service.current()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('keeps the current language when a switch fails', async () => {
    const service = setup();
    await service.init();
    answers['as'] = failing;
    expect(await service.use('as')).toBe(false);
    expect(service.current()).toBe('en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it('the last choice wins when an earlier one is still loading', async () => {
    const service = setup();
    await service.init();
    let release!: () => void;
    answers['as'] = () => new Promise((resolve) => (release = () => resolve({ hello: 'নমস্কাৰ' })));
    const toAssamese = service.use('as');
    expect(await service.use('en')).toBe(true);
    release();
    expect(await toAssamese).toBe(false);
    expect(service.current()).toBe('en');
  });

  it('switches and remembers the choice', async () => {
    const service = setup();
    await service.init();
    expect(await service.use('as')).toBe(true);
    expect(service.current()).toBe('as');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('as');
  });
});

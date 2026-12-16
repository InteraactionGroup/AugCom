import {TestBed} from '@angular/core/testing';
import {BoardFormatError, parseBoard} from '../model/board-validation';
import {createId} from '../model/ids';
import {defaultSettings} from '../model/settings.model';
import {APP_DB_NAME, AppDatabase} from '../storage/app-database';
import {AugcomFileError, parseAugcomFile} from '../storage/augcom-file';
import {AugcomRepository} from '../storage/augcom-repository';
import {WorkspaceService} from '../storage/workspace.service';
import {SpeechService} from '../speech/speech.service';
import {I18nService} from './i18n.service';
import {detectLanguage, LANGUAGE_CACHE_KEY, LanguagePreferenceService} from './language-preference.service';
import {TranslatableError} from './translatable-error';

describe('Langue du navigateur', () => {
  it('première langue prise en charge dans les préférences, sinon le français', () => {
    expect(detectLanguage(['en-US', 'fr-FR'])).toBe('en');
    expect(detectLanguage(['de-DE', 'fr_CA', 'en'])).toBe('fr');
    expect(detectLanguage(['de', 'es'])).toBe('fr');
    expect(detectLanguage([])).toBe('fr');
  });
});

describe('Préférence de langue (profil)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}]});
    localStorage.removeItem(LANGUAGE_CACHE_KEY);
  });

  afterEach(async () => {
    TestBed.inject(I18nService).setLanguage('fr');
    localStorage.removeItem(LANGUAGE_CACHE_KEY);
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  it('langue de départ : dernière langue affichée, sinon celle du navigateur', () => {
    const preference = TestBed.inject(LanguagePreferenceService);
    expect(preference.initialLanguage()).toBe(detectLanguage(navigator.languages));
    localStorage.setItem(LANGUAGE_CACHE_KEY, 'en');
    expect(preference.initialLanguage()).toBe('en');
    localStorage.setItem(LANGUAGE_CACHE_KEY, 'de');
    expect(preference.initialLanguage()).toBe(detectLanguage(navigator.languages));
  });

  it('le profil chargé impose sa langue à l\'interface', async () => {
    const repository = TestBed.inject(AugcomRepository);
    const now = new Date().toISOString();
    await repository.createProfile({id: 'p-en', name: 'Sam', avatarMediaId: null, createdAt: now, updatedAt: now}, defaultSettings('en'), []);
    const i18n = TestBed.inject(I18nService);
    TestBed.inject(LanguagePreferenceService);
    await TestBed.inject(WorkspaceService).start('fr');
    TestBed.tick();
    expect(i18n.language()).toBe('en');
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBe('en');
  });

  it('choisir une langue traduit l\'interface, l\'enregistre dans le profil et la garde pour le premier affichage', async () => {
    const preference = TestBed.inject(LanguagePreferenceService);
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start('fr');
    TestBed.tick();

    preference.choose('en');
    TestBed.tick();
    expect(TestBed.inject(I18nService).language()).toBe('en');
    expect(workspace.settings().language).toBe('en');
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBe('en');
    await workspace.flush();
    expect((await TestBed.inject(AugcomRepository).getSettings(workspace.profile()!.id)).language).toBe('en');
  });
});

describe('Erreurs traduites', () => {
  const i18n = () => TestBed.inject(I18nService);
  afterEach(() => i18n().setLanguage('fr'));

  it('le message reste en français (journaux, tests), le texte affiché suit la langue', () => {
    const error = new TranslatableError('error.unknownBoard', {id: 'b1'});
    expect(error.message).toBe('Grille inconnue : b1.');
    i18n().setLanguage('en');
    expect(i18n().describeError(error)).toBe('Unknown board: b1.');
  });

  it('grille invalide : emplacement conservé, raison traduite', () => {
    let error: unknown;
    try {
      parseBoard({schemaVersion: 1, pages: []});
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(BoardFormatError);
    expect(i18n().describeError(error)).toBe('grille.pages : au moins une page attendue');
    i18n().setLanguage('en');
    expect(i18n().describeError(error)).toBe('grille.pages : at least one page expected');
  });

  it('fichier refusé : le détail d\'une grille invalide est traduit', () => {
    let error: unknown;
    try {
      parseAugcomFile(JSON.stringify({format: 'augcom', version: 1, appVersion: '2.0.0', exportedAt: new Date().toISOString(),
        kind: 'board', board: {schemaVersion: 1, pages: []}, media: []}));
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(AugcomFileError);
    i18n().setLanguage('en');
    expect(i18n().describeError((error as AugcomFileError).detail)).toContain('at least one page expected');
  });

  it('erreur du navigateur : message d\'origine', () => {
    expect(i18n().describeError(new DOMException('QuotaExceededError'))).toBe('QuotaExceededError');
    expect(i18n().describeError('texte')).toBe('texte');
  });
});

describe('Synthèse vocale et langue', () => {
  it('voix proposées : uniquement celles de la langue demandée, triées par nom', () => {
    const speech = TestBed.inject(SpeechService);
    speech.voices.set([
      {uri: 'v1', name: 'Zoé', lang: 'fr-FR'},
      {uri: 'v2', name: 'Daniel', lang: 'en-GB'},
      {uri: 'v3', name: 'Amélie', lang: 'fr_CA'},
      {uri: 'v4', name: 'Anna', lang: 'de-DE'},
    ]);
    expect(speech.voicesFor('fr').map(voice => voice.uri)).toStrictEqual(['v3', 'v1']);
    expect(speech.voicesFor('en').map(voice => voice.uri)).toStrictEqual(['v2']);
  });

  it('parle la langue de l\'interface ; voix choisie introuvable → voix par défaut de la langue', () => {
    const speech = TestBed.inject(SpeechService);
    if (!speech.supported) return;
    const spoken: SpeechSynthesisUtterance[] = [];
    vi.spyOn(speechSynthesis, 'speak').mockImplementation(utterance => spoken.push(utterance));
    vi.spyOn(speechSynthesis, 'cancel').mockImplementation(() => undefined);
    const settings = defaultSettings('fr').speech;
    settings.voices = {fr: null, en: 'voix-disparue'};

    speech.speak('bonjour', settings, 'fr');
    speech.speak('hello', settings, 'en');
    expect(spoken.map(utterance => [utterance.text, utterance.lang])).toStrictEqual([['bonjour', 'fr-FR'], ['hello', 'en-GB']]);
    vi.restoreAllMocks();
  });
});

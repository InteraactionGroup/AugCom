import {DestroyRef, DOCUMENT, inject, Injectable, signal} from '@angular/core';
import {Language} from '../i18n/i18n.service';
import {ProfileSettings} from '../model/settings.model';

/** Langue BCP 47 de la synthèse pour chaque langue de l'application. */
const SPEECH_LANG: Record<Language, string> = {fr: 'fr-FR', en: 'en-GB'};

/** Voix proposée dans les réglages. */
export interface VoiceOption {
  uri: string;
  name: string;
  lang: string;
}

/**
 * Synthèse vocale du navigateur (Web Speech API).
 *
 * - `supported` est faux si le navigateur n'a pas de synthèse : l'interface le signale
 *   au lieu d'échouer en silence.
 * - Les voix arrivent parfois après le chargement (`voiceschanged`) : `voices` se met à jour.
 * - Une nouvelle prise de parole interrompt la précédente (on ne met pas les cases en file).
 */
@Injectable({providedIn: 'root'})
export class SpeechService {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly synth: SpeechSynthesis | null =
    this.window && 'speechSynthesis' in this.window && typeof SpeechSynthesisUtterance !== 'undefined'
      ? this.window.speechSynthesis : null;

  readonly supported = this.synth !== null;
  readonly voices = signal<VoiceOption[]>([]);
  readonly speaking = signal(false);

  constructor() {
    if (!this.synth) return;
    const synth = this.synth;
    const refresh = () => this.voices.set(synth.getVoices().map(voice => ({uri: voice.voiceURI, name: voice.name, lang: voice.lang})));
    refresh();
    synth.addEventListener?.('voiceschanged', refresh);
    inject(DestroyRef).onDestroy(() => {
      synth.removeEventListener?.('voiceschanged', refresh);
      synth.cancel();
    });
  }

  /**
   * Prononce `text` dans `language` (la langue de l'interface), avec la voix choisie pour
   * cette langue si elle existe encore, sinon la voix par défaut du navigateur pour la langue.
   * `muted` force le silence (action « couper le son » de la session). Renvoie `false` si
   * rien n'a été prononcé.
   */
  speak(text: string, speech: ProfileSettings['speech'], language: Language, muted = false): boolean {
    const content = text.trim();
    if (!this.synth || !content || muted || speech.volume === 0) {
      return false;
    }
    this.synth.cancel();
    const utterance = new SpeechSynthesisUtterance(content);
    const uri = speech.voices[language];
    const voice = uri ? this.synth.getVoices().find(item => item.voiceURI === uri) : undefined;
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = SPEECH_LANG[language];
    }
    utterance.volume = speech.volume;
    utterance.rate = speech.rate;
    utterance.pitch = speech.pitch;
    utterance.onstart = () => this.speaking.set(true);
    utterance.onend = utterance.onerror = () => this.speaking.set(false);
    this.synth.speak(utterance);
    return true;
  }

  /** Voix installées pour une langue de l'application (`fr` → `fr-FR`, `fr-CA`…). */
  voicesFor(language: Language): VoiceOption[] {
    return this.voices().filter(voice => voice.lang.toLowerCase().replace('_', '-').split('-')[0] === language)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  stop(): void {
    this.synth?.cancel();
    this.speaking.set(false);
  }
}

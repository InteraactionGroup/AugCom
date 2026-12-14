import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {IMAGE_POSITIONS, ProfileSettings, THEMES, TILE_CONTENTS} from '../../core/model/settings.model';
import {SpeechService} from '../../core/speech/speech.service';
import {WorkspaceService} from '../../core/storage/workspace.service';

/**
 * Réglages du profil ouvert : apparence (thème, contenu et texte des cases), voix,
 * délais de sélection. Chaque changement s'applique tout de suite et s'enregistre seul.
 */
@Component({
  selector: 'app-settings',
  imports: [TranslatePipe],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  protected readonly workspace = inject(WorkspaceService);
  protected readonly speech = inject(SpeechService);
  private readonly i18n = inject(I18nService);

  protected readonly themes = THEMES;
  protected readonly tileContents = TILE_CONTENTS;
  protected readonly imagePositions = IMAGE_POSITIONS;
  protected readonly settings = this.workspace.settings;
  protected readonly saveKey = computed<TranslationKey>(() => `save.${this.workspace.saveStatus()}`);

  /** Voix de la langue de l'interface d'abord, puis les autres. */
  protected readonly voices = computed(() => {
    const prefix = this.i18n.language();
    return [...this.speech.voices()].sort((a, b) =>
      Number(!b.lang.toLowerCase().startsWith(prefix)) - Number(!a.lang.toLowerCase().startsWith(prefix))
      || a.name.localeCompare(b.name));
  });

  constructor() {
    void this.workspace.start(this.i18n.language());
  }

  protected key(prefix: string, value: string): TranslationKey {
    return `${prefix}.${value}` as TranslationKey;
  }

  protected setDisplay<K extends keyof ProfileSettings['display']>(name: K, value: ProfileSettings['display'][K]): void {
    this.workspace.updateSettings(settings => {
      settings.display[name] = value;
    });
  }

  protected setSpeech<K extends keyof ProfileSettings['speech']>(name: K, value: ProfileSettings['speech'][K]): void {
    this.workspace.updateSettings(settings => {
      settings.speech[name] = value;
    });
  }

  protected setSelection<K extends keyof ProfileSettings['selection']>(name: K, value: ProfileSettings['selection'][K]): void {
    this.workspace.updateSettings(settings => {
      settings.selection[name] = value;
    });
  }

  protected numberOf(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected percent(value: number): number {
    return Math.round(value * 100);
  }

  protected testVoice(): void {
    this.speech.speak(this.i18n.t('settings.testSentence'), this.settings().speech, this.i18n.language());
  }
}

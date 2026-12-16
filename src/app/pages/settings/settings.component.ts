import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {RouterLink} from '@angular/router';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {IMAGE_POSITIONS, ProfileSettings, THEMES, TILE_CONTENTS} from '../../core/model/settings.model';
import {SpeechService} from '../../core/speech/speech.service';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {PalettesComponent} from './palettes.component';

/**
 * Réglages du profil ouvert : apparence (thème, contenu et texte des cases), voix,
 * délais de sélection. Chaque changement s'applique tout de suite et s'enregistre seul.
 */
@Component({
  selector: 'app-settings',
  imports: [TranslatePipe, RouterLink, PalettesComponent],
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

  /** Voix installées pour la langue de l'interface (la synthèse parle cette langue). */
  protected readonly voices = computed(() => this.speech.voicesFor(this.i18n.language()));
  protected readonly selectedVoice = computed(() => this.settings().speech.voices[this.i18n.language()]);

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

  protected setEditButton(showButton: boolean): void {
    this.workspace.updateSettings(settings => {
      settings.editing.showButton = showButton;
    });
  }

  protected setAgreement(agreement: boolean): void {
    this.workspace.updateSettings(settings => {
      settings.grammar.agreement = agreement;
    });
  }

  /** Voix choisie pour la langue de l'interface (`null` = voix par défaut de la langue). */
  protected setVoice(uri: string | null): void {
    const language = this.i18n.language();
    this.workspace.updateSettings(settings => {
      settings.speech.voices[language] = uri;
    });
  }

  /** Nombre écrit à la façon de la langue de l'interface (« 1,5 » en français). */
  protected decimal(value: number): string {
    return new Intl.NumberFormat(this.i18n.language(), {maximumFractionDigits: 1}).format(value);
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

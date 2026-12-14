import {computed, inject, Injectable, signal} from '@angular/core';
import {I18nService} from '../../core/i18n/i18n.service';
import {ImageRef, InteractionKind, Page, Tile, WordForm} from '../../core/model/board.model';
import {SpeechService} from '../../core/speech/speech.service';
import {WorkspaceService} from '../../core/storage/workspace.service';

/** Un mot de la barre de phrase. */
export interface SentenceItem {
  /** Identifiant propre à l'élément (un même mot peut figurer deux fois). */
  key: number;
  tileId: string;
  text: string;
  spoken: string;
  image: ImageRef | null;
}

/** Pas de réglage du volume par les actions `volumeUp` / `volumeDown`. */
const VOLUME_STEP = 0.1;

/**
 * État de l'écran de communication (une instance par écran) : page affichée et chemin
 * parcouru dans les dossiers, phrase en cours, son coupé, formes proposées.
 *
 * Reprend le comportement de la v1 (`TileComponent.action`, `HistoricService`) : un clic
 * exécute les actions de la case puis ouvre son dossier ; l'appui long montre les autres
 * formes du mot. Le chemin est une vraie pile (correction du bug `window.length` de la v1).
 */
@Injectable()
export class CommunicationState {
  private readonly workspace = inject(WorkspaceService);
  private readonly speech = inject(SpeechService);
  private readonly i18n = inject(I18nService);
  private nextKey = 1;

  /** Pages ouvertes depuis l'accueil de la grille (vide = accueil). */
  private readonly path = signal<string[]>([]);

  readonly sentence = signal<SentenceItem[]>([]);
  readonly muted = signal(false);
  /** Case dont on montre les autres formes (fenêtre), ou `null`. */
  readonly formsTile = signal<Tile | null>(null);

  /** Page affichée : dernière page du chemin encore présente dans la grille, sinon l'accueil. */
  readonly page = computed<Page | null>(() => {
    const board = this.workspace.board();
    if (!board) return null;
    const path = this.path();
    for (let i = path.length - 1; i >= 0; i--) {
      const page = board.pages.find(item => item.id === path[i]);
      if (page) return page;
    }
    return board.pages.find(item => item.id === board.homePageId) ?? board.pages[0];
  });

  readonly atHome = computed(() => {
    const board = this.workspace.board();
    return !board || this.page()?.id === board.homePageId;
  });

  /** Exécute les actions d'une interaction sur une case, puis ouvre son dossier (clic seulement). */
  trigger(tile: Tile, kind: InteractionKind): void {
    const form = tile.forms[0];
    for (const action of tile.interactions[kind]) {
      switch (action) {
        case 'display':
          this.addToSentence(tile, form);
          break;
        case 'speak':
          this.say(this.spokenText(form));
          break;
        case 'showForms':
          if (tile.forms.length > 1) this.formsTile.set(tile);
          break;
        case 'back':
          this.back();
          break;
        case 'home':
          this.home();
          break;
        case 'volumeUp':
          this.changeVolume(VOLUME_STEP);
          break;
        case 'volumeDown':
          this.changeVolume(-VOLUME_STEP);
          break;
        case 'mute':
          this.muted.update(muted => !muted);
          break;
      }
    }
    if (kind === 'click' && tile.targetPageId) {
      this.open(tile.targetPageId);
    }
  }

  /** Choix d'une forme dans la fenêtre des formes : elle est affichée et prononcée. */
  chooseForm(tile: Tile, form: WordForm): void {
    this.formsTile.set(null);
    this.addToSentence(tile, form);
    this.say(this.spokenText(form));
  }

  open(pageId: string): void {
    this.path.update(path => [...path, pageId]);
  }

  back(): void {
    this.path.update(path => path.slice(0, -1));
  }

  home(): void {
    this.path.set([]);
  }

  speakSentence(): void {
    this.say(this.sentence().map(item => item.spoken).join(' '));
  }

  speakItem(item: SentenceItem): void {
    this.say(item.spoken);
  }

  removeLast(): void {
    this.sentence.update(items => items.slice(0, -1));
  }

  clear(): void {
    this.sentence.set([]);
    this.speech.stop();
  }

  private addToSentence(tile: Tile, form: WordForm): void {
    const item: SentenceItem = {key: this.nextKey++, tileId: tile.id, text: form.text, spoken: this.spokenText(form), image: form.image};
    this.sentence.update(items => [...items, item]);
  }

  private say(text: string): void {
    this.speech.speak(text, this.workspace.settings().speech, this.i18n.language(), this.muted());
  }

  private spokenText(form: WordForm): string {
    return form.spokenText ?? form.text;
  }

  private changeVolume(delta: number): void {
    this.workspace.updateSettings(settings => {
      settings.speech.volume = Math.round(Math.min(1, Math.max(0, settings.speech.volume + delta)) * 10) / 10;
    });
  }
}

import {afterNextRender, ChangeDetectionStrategy, Component, computed, DOCUMENT, ElementRef, inject, Injector, signal} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {boardSheets} from '../../core/exports/board-spreadsheet';
import {WordBoardService} from '../../core/generator/word-board.service';
import {I18nService, TranslationKey, TranslationParams} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {Board} from '../../core/model/board.model';
import {createEmptyBoard, createStarterBoard} from '../../core/model/starter-board';
import {AUGCOM_FILE_EXTENSION, serializeAugcomFile} from '../../core/storage/augcom-file';
import {BackupService} from '../../core/storage/backup.service';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {downloadBlob, downloadJson, safeFileName} from '../../shared/download';
import {createXlsx} from '../../shared/xlsx';
import {EMPTY_WORD_LIST, readWordList, WordListForm, WordListFormComponent} from './word-list-form.component';

type Panel = 'rename' | 'delete';

interface Message {
  kind: 'success' | 'error';
  key: TranslationKey;
  params?: TranslationParams;
  detail?: unknown;
}

const CONTENTS = ['empty', 'words', 'sample'] as const;
type Content = typeof CONTENTS[number];

/**
 * Page « Mes grilles » (`#/grilles`) : grilles du profil ouvert (utiliser, modifier,
 * renommer, dupliquer, exporter, en fichier ou en tableau, supprimer) et création d'une grille vide,
 * d'exemple ou à partir d'une liste de mots (générateur).
 * La suppression est définitive : elle se confirme, et la dernière grille ne se supprime pas.
 */
@Component({
  selector: 'app-boards',
  imports: [TranslatePipe, RouterLink, WordListFormComponent],
  templateUrl: './boards.component.html',
  styles: `
    :host { display: block; }
    .boards { margin: 0; padding: 0; list-style: none; }
    .boards__name { margin-block-end: var(--ac-space-1); overflow-wrap: anywhere; }
    .ac-details .ac-actions { padding-block-end: var(--ac-space-1); }
    .boards__info { color: var(--ac-color-text-muted); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardsComponent {
  protected readonly workspace = inject(WorkspaceService);
  protected readonly i18n = inject(I18nService);
  private readonly backup = inject(BackupService);
  private readonly wordBoards = inject(WordBoardService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly contents = CONTENTS;
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  /** Carte où l'on renomme, ou confirme une suppression. */
  private readonly panel = signal<{boardId: string; kind: Panel} | null>(null);
  /** Carte dont les autres actions sont dépliées (retenu : le focus y revient après « Annuler »). */
  protected readonly moreOpen = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly newName = signal('');
  protected readonly newContent = signal<Content>('empty');
  protected readonly wordList = signal<WordListForm>(EMPTY_WORD_LIST);
  protected readonly canCreate = computed(() => !this.busy() && !!this.newName().trim()
    && (this.newContent() !== 'words' || readWordList(this.wordList()).size !== null));

  constructor() {
    void this.workspace.start(this.i18n.language());
  }

  protected date(iso: string): string {
    return new Intl.DateTimeFormat(this.i18n.language(), {dateStyle: 'long'}).format(new Date(iso));
  }

  protected label(action: TranslationKey, board: Board): string {
    return this.i18n.t('boards.actionLabel', {action: this.i18n.t(action), name: board.name});
  }

  protected contentKey(content: Content): TranslationKey {
    return `boards.content.${content}`;
  }

  protected isPanel(board: Board, kind: Panel): boolean {
    const panel = this.panel();
    return panel?.boardId === board.id && panel.kind === kind;
  }

  protected toggleMore(event: Event, board: Board): void {
    const {open} = event.target as HTMLDetailsElement;
    if (open) this.moreOpen.set(board.id);
    else if (this.moreOpen() === board.id && !this.panel()) this.moreOpen.set(null);
  }

  protected openPanel(board: Board, kind: Panel): void {
    this.name.set(board.name);
    this.message.set(null);
    this.panel.set({boardId: board.id, kind});
    this.moreOpen.set(board.id);
    this.focus('[data-panel-focus]');
  }

  /** Ferme et rend le focus au bouton qui avait ouvert. */
  protected closePanel(): void {
    const panel = this.panel();
    this.panel.set(null);
    if (panel) this.focus(`[data-${panel.kind}="${CSS.escape(panel.boardId)}"]`);
  }

  protected open(board: Board, route: '/' | '/edition'): Promise<void> {
    return this.run(async () => {
      await this.workspace.selectBoard(board.id);
      await this.router.navigateByUrl(route);
    });
  }

  protected rename(event: Event, board: Board): Promise<void> {
    event.preventDefault();
    const name = this.name().trim();
    if (!name) return Promise.resolve();
    return this.run(async () => {
      await this.workspace.renameBoard(board.id, name);
      this.closePanel();
      this.message.set({kind: 'success', key: 'boards.renamed', params: {name}});
    });
  }

  protected duplicate(board: Board): Promise<void> {
    return this.run(async () => {
      const copy = await this.workspace.duplicateBoard(board.id, this.i18n.t('boards.copyName', {name: board.name}));
      this.message.set({kind: 'success', key: 'boards.duplicated', params: {name: copy.name}});
    });
  }

  protected export(board: Board): Promise<void> {
    return this.run(async () => {
      const name = safeFileName(board.name) + AUGCOM_FILE_EXTENSION;
      downloadJson(this.document, serializeAugcomFile(await this.backup.createBoardExport(board.id)), name);
      this.message.set({kind: 'success', key: 'data.export.done', params: {name}});
    });
  }

  /** Mots de la grille dans un classeur, pour les relire ou les partager (sans retour possible dans AugCom). */
  protected exportSpreadsheet(board: Board): Promise<void> {
    return this.run(async () => {
      const name = `${safeFileName(board.name)}.xlsx`;
      downloadBlob(this.document, createXlsx(boardSheets(board, key => this.i18n.t(key))), name);
      this.message.set({kind: 'success', key: 'data.export.done', params: {name}});
    });
  }

  protected remove(board: Board): Promise<void> {
    return this.run(async () => {
      await this.workspace.deleteBoard(board.id);
      this.panel.set(null);
      this.message.set({kind: 'success', key: 'boards.deleted', params: {name: board.name}});
      this.focus('h1');
    });
  }

  /** Crée la grille, l'ouvre et passe à sa modification. */
  protected create(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.newName().trim();
    const profile = this.workspace.profile();
    if (!this.canCreate() || !profile) return Promise.resolve();
    if (this.newContent() === 'words') return this.createFromWords(profile.id, name);
    return this.run(async () => {
      const make = this.newContent() === 'sample' ? createStarterBoard : createEmptyBoard;
      const board = await this.workspace.addBoard({...make(profile.id, this.i18n.language()), name});
      await this.workspace.selectBoard(board.id);
      await this.router.navigateByUrl('/edition');
    });
  }

  private createFromWords(profileId: string, name: string): Promise<void> {
    const {words, size} = readWordList(this.wordList());
    if (!size) return Promise.resolve();
    return this.run(async () => {
      const {board, found} = await this.wordBoards.create({
        profileId, name, words, size, language: this.i18n.language(), library: this.wordList().library || null,
      });
      await this.workspace.addBoard(board);
      await this.workspace.selectBoard(board.id);
      await this.router.navigateByUrl('/edition', {state: {generated: {found, total: words.length}}});
    });
  }

  /** Une opération à la fois ; un échec est affiché. */
  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      await action();
    } catch (error) {
      this.message.set({kind: 'error', key: 'boards.error', detail: error});
    } finally {
      this.busy.set(false);
    }
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {injector: this.injector});
  }
}

import {signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {createId} from '../../core/model/ids';
import {SpeechService} from '../../core/speech/speech.service';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {ImageUrlService} from '../../core/media/image-url.service';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {CommunicationPage} from './communication.page';

describe('Écran de communication', () => {
  let speak: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<CommunicationPage>;
  let el: HTMLElement;

  beforeEach(async () => {
    speak = vi.fn().mockReturnValue(true);
    TestBed.configureTestingModule({
      imports: [CommunicationPage],
      providers: [
        provideRouter([]),
        {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`},
        {provide: SpeechService, useValue: {supported: true, voices: signal([]), speaking: signal(false), speak, stop: vi.fn()}},
      ],
    });
    fixture = TestBed.createComponent(CommunicationPage);
    await TestBed.inject(WorkspaceService).start();
    await fixture.whenStable();
    el = fixture.nativeElement;
  });

  afterEach(async () => {
    fixture.destroy();
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  const tiles = () => Array.from(el.querySelectorAll<HTMLButtonElement>('app-tile button'));
  const tile = (text: string) => tiles().find(button => button.textContent?.includes(text))!;
  const words = () => Array.from(el.querySelectorAll('app-sentence-bar li button')).map(button => button.textContent?.trim());
  const title = () => el.querySelector('.board-nav__title')?.textContent?.trim();
  const settle = () => fixture.whenStable();

  it('affiche la page d\'accueil de la grille : titre h1 et cases dans l\'ordre de lecture', () => {
    expect(title()).toBe('Accueil');
    expect(tiles().map(button => button.querySelector('.tile__text')?.textContent)).toStrictEqual(['moi', 'fruits', 'vous', 'phrases', 'lieux', 'non']);
    expect(el.querySelector('[data-testid=nav-back]')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('le crayon mène à la modification de la page affichée ; un réglage le masque', async () => {
    const pencil = () => el.querySelector('[data-testid=edit-board]');
    const workspace = TestBed.inject(WorkspaceService);
    expect(pencil()?.getAttribute('href')).toBe(`/edition?page=${workspace.board()!.homePageId}`);
    workspace.updateSettings(settings => {
      settings.editing.showButton = false;
    });
    await settle();
    expect(pencil()).toBeNull();
  });

  it('un clic ajoute le mot à la phrase et le prononce', async () => {
    tile('moi').click();
    await settle();
    expect(words()).toStrictEqual(['moi']);
    expect(speak).toHaveBeenCalledWith('moi', expect.objectContaining({volume: 1}), 'fr', false);
  });

  it('les temps des verbes ne sont proposés que sur une page qui a des verbes', async () => {
    expect(el.querySelector('[data-testid=tenses]')).toBeNull();
    tile('phrases').click();
    await settle();
    expect([...el.querySelectorAll('[data-tense]')].map(b => b.textContent!.trim())).toStrictEqual(['Présent', 'Passé', 'Futur']);
  });

  it('un dossier s\'ouvre ; retour et accueil ramènent à la page d\'accueil', async () => {
    tile('lieux').click();
    await settle();
    expect(title()).toBe('Lieux');
    tile('dedans').click();
    await settle();
    expect(title()).toBe('Dedans');
    el.querySelector<HTMLButtonElement>('[data-testid=nav-back]')!.click();
    await settle();
    expect(title()).toBe('Lieux');
    el.querySelector<HTMLButtonElement>('[data-testid=nav-home]')!.click();
    await settle();
    expect(title()).toBe('Accueil');
    // Un dossier ouvre sa page, sans ajouter son nom à la phrase ni le prononcer.
    expect(words()).toStrictEqual([]);
    expect(speak).not.toHaveBeenCalled();
  });

  it('barre de phrase : lire la phrase, effacer le dernier mot, tout effacer', async () => {
    tile('moi').click();
    tile('non').click();
    await settle();
    speak.mockClear();
    el.querySelector<HTMLButtonElement>('[data-testid=speak-sentence]')!.click();
    expect(speak).toHaveBeenCalledWith('moi non', expect.anything(), 'fr', false);
    el.querySelector<HTMLButtonElement>('[data-testid=backspace]')!.click();
    await settle();
    expect(words()).toStrictEqual(['moi']);
    el.querySelector<HTMLButtonElement>('[data-testid=clear]')!.click();
    await settle();
    expect(words()).toStrictEqual([]);
    expect(el.querySelector('[data-testid=speak-sentence]')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('appui long au clavier (Maj + Entrée) : fenêtre des autres formes, la forme choisie va dans la phrase', async () => {
    TestBed.inject(WorkspaceService).updateBoard(board => {
      board.pages[0].tiles[0].forms.push({text: 'je', spokenText: null, image: null, grammar: {person: 'first'}});
    });
    await settle();
    tile('moi').dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', shiftKey: true, bubbles: true}));
    await settle();
    const dialog = el.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('h2')?.textContent).toContain('Autres formes de « moi »');
    const je = Array.from(dialog.querySelectorAll('button')).find(button => button.textContent?.trim() === 'je')!;
    je.click();
    await settle();
    expect(dialog.open).toBe(false);
    expect(words()).toStrictEqual(['je']);
  });

  it('les cases s\'accordent à la phrase ; effacer un mot corrige l\'accord ; temps ; réglage', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    const shown = () => tiles().map(button => button.querySelector('.tile__text')!.textContent);
    const press = async (target: HTMLElement) => {
      target.click();
      await settle();
    };
    const tense = (name: string) => el.querySelector<HTMLElement>(`[data-tense=${name}]`)!;
    await press(tile('phrases'));
    await press(el.querySelector<HTMLElement>('[data-testid=clear]')!);
    const eat = shown().indexOf('manger');
    await press(tiles()[shown().indexOf('nous')]);
    expect(shown()[eat]).toBe('mangeons');
    speak.mockClear();
    await press(tiles()[eat]);
    expect(speak).toHaveBeenCalledWith('mangeons', expect.anything(), 'fr', false);
    expect(words()).toStrictEqual(['nous', 'mangeons']);
    expect(shown()[eat]).toBe('manger');
    await press(el.querySelector<HTMLElement>('[data-testid=backspace]')!);
    expect(shown()[eat]).toBe('mangeons');

    await press(tense('future'));
    expect(tense('future').getAttribute('aria-pressed')).toBe('true');
    expect(shown()[eat]).toBe('mangerons');
    expect(words()).toStrictEqual(['nous']);

    // Formes au même texte : une seule fois dans la fenêtre.
    tiles()[shown().indexOf('boirons')].dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', shiftKey: true, bubbles: true}));
    await settle();
    const offered = [...el.querySelectorAll('.forms-dialog__list button')].map(item => item.textContent!.trim());
    expect(offered).toContain('bois');
    expect(new Set(offered).size).toBe(offered.length);

    workspace.updateSettings(settings => {
      settings.grammar.agreement = false;
    });
    await settle();
    expect(shown()[eat]).toBe('manger');
    expect(el.querySelector('[data-testid=tenses]')).toBeNull();
  });

  it('élisions : écrites et lues, défaites en effaçant un mot, absentes si l\'accord est désactivé', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    const press = async (target: HTMLElement) => {
      target.click();
      await settle();
    };
    await press(tile('phrases'));
    await press(el.querySelector<HTMLElement>('[data-testid=clear]')!);
    await press(tiles().find(button => button.querySelector('.tile__text')!.textContent === 'je')!);
    await press(el.querySelector<HTMLElement>('[data-tense=past]')!);
    await press(tile('étais'));
    expect(words()).toStrictEqual(['j\'', 'étais']);
    speak.mockClear();
    await press(el.querySelector<HTMLElement>('[data-testid=speak-sentence]')!);
    expect(speak).toHaveBeenCalledWith('j\'étais', expect.anything(), 'fr', false);
    workspace.updateSettings(settings => {
      settings.grammar.agreement = false;
    });
    await settle();
    expect(words()).toStrictEqual(['je', 'étais']);
    workspace.updateSettings(settings => {
      settings.grammar.agreement = true;
    });
    await press(el.querySelector<HTMLElement>('[data-testid=backspace]')!);
    expect(words()).toStrictEqual(['je']);
  });

  it('contractions : « à » et « le » ne font qu\'un mot, jusqu\'à ce que l\'on efface le suivant', async () => {
    TestBed.inject(WorkspaceService).updateBoard(board => {
      ['à', 'le', 'parc'].forEach((text, i) => {
        board.pages[0].tiles[i].forms = [{text, spokenText: null, image: null, grammar: {}}];
        board.pages[0].tiles[i].partOfSpeech = 'none';
        board.pages[0].tiles[i].targetPageId = null;
        board.pages[0].tiles[i].interactions.click = ['display', 'speak'];
      });
    });
    await settle();
    for (const button of tiles().slice(0, 3)) {
      button.click();
      await settle();
    }
    expect(words()).toStrictEqual(['au', 'parc']);
    speak.mockClear();
    el.querySelector<HTMLElement>('[data-testid=speak-sentence]')!.click();
    expect(speak).toHaveBeenCalledWith('au parc', expect.anything(), 'fr', false);
    el.querySelector<HTMLElement>('[data-testid=backspace]')!.click();
    await settle();
    expect(words()).toStrictEqual(['à', 'le']);
  });

  it('une forme accordée sans image garde le pictogramme de la case', async () => {
    // Sans paquet de pictogrammes (CI), l'image échoue et serait retirée avant la vérification.
    vi.spyOn(TestBed.inject(ImageUrlService), 'markFailed').mockImplementation(() => undefined);
    const workspace = TestBed.inject(WorkspaceService);
    workspace.updateBoard(board => {
      const tile = board.pages[0].tiles[4];
      tile.partOfSpeech = 'verb';
      tile.forms.push({text: 'refuse', spokenText: null, image: null, grammar: {person: 'first', number: 'singular'}});
    });
    await settle();
    const before = tile('non').querySelector('img')!.getAttribute('src');
    tile('moi').click();
    await settle();
    expect(tile('refuse').querySelector('img')!.getAttribute('src')).toBe(before);
  });

  it('double appui : seules les actions du double appui sont exécutées', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    workspace.updateSettings(settings => {
      settings.selection.doubleClickMs = 150;
    });
    workspace.updateBoard(board => {
      board.pages[0].tiles[4].interactions.doubleClick = ['speak'];
    });
    await settle();
    speak.mockClear();
    tile('non').click();
    tile('non').click();
    await new Promise(resolve => setTimeout(resolve, 250));
    await settle();
    expect(words()).toStrictEqual([]);
    expect(speak).toHaveBeenCalledTimes(1);

    tile('non').click();
    await new Promise(resolve => setTimeout(resolve, 250));
    await settle();
    expect(words()).toStrictEqual(['non']);
  });

  it('appui maintenu : déclenche l\'appui long sans clic au relâchement', async () => {
    vi.useFakeTimers();
    try {
      TestBed.inject(WorkspaceService).updateBoard(board => {
        board.pages[0].tiles[0].forms.push({text: 'je', spokenText: null, image: null, grammar: {}});
      });
      await vi.advanceTimersByTimeAsync(0);
      const button = tile('moi');
      button.dispatchEvent(new PointerEvent('pointerdown', {button: 0, bubbles: true}));
      await vi.advanceTimersByTimeAsync(1000);
      button.dispatchEvent(new PointerEvent('pointerup', {button: 0, bubbles: true}));
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      TestBed.tick();
      expect(el.querySelector<HTMLDialogElement>('dialog')!.open).toBe(true);
      expect(words()).toStrictEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('clavier', () => {
    beforeEach(() => document.body.appendChild(el));
    afterEach(() => el.remove());

    const key = (target: Element, name: string, init: KeyboardEventInit = {}) =>
      target.dispatchEvent(new KeyboardEvent('keydown', {key: name, bubbles: true, cancelable: true, ...init}));

    it('la grille est un seul arrêt de tabulation : seule la case active a tabindex="0"', () => {
      expect(tiles().map(button => button.tabIndex)).toStrictEqual([0, -1, -1, -1, -1, -1]);
    });

    it('les flèches déplacent le focus et le tabindex suit la case active', async () => {
      tiles()[0].focus();
      key(tiles()[0], 'ArrowRight');
      await settle();
      expect(document.activeElement?.textContent).toContain('fruits');
      key(document.activeElement!, 'ArrowDown');
      await settle();
      expect(document.activeElement?.textContent).toContain('lieux');
      key(document.activeElement!, 'End');
      await settle();
      expect(document.activeElement?.textContent).toContain('non');
      expect(tiles().map(button => button.tabIndex)).toStrictEqual([-1, -1, -1, -1, -1, 0]);
    });

    it('une touche fléchée au bord de la grille est absorbée sans déplacer le focus', async () => {
      tiles()[0].focus();
      const handled = !key(tiles()[0], 'ArrowLeft');
      await settle();
      expect(handled).toBe(true);
      expect(document.activeElement).toBe(tiles()[0]);
    });

    it('ouvrir un dossier met le focus sur la première case de la nouvelle page et annonce la page', async () => {
      tile('lieux').focus();
      tile('lieux').click();
      await settle();
      await new Promise(resolve => requestAnimationFrame(resolve));
      expect(title()).toBe('Lieux');
      expect(document.activeElement?.textContent).toContain('dedans');
      expect(el.querySelector('p[role=status]')?.textContent).toBe('Page Lieux');
    });

    it('les boutons inactifs gardent le focus (aria-disabled) : effacer la phrase ne perd pas le focus', async () => {
      tile('moi').click();
      await settle();
      const clear = el.querySelector<HTMLButtonElement>('[data-testid=clear]')!;
      clear.focus();
      clear.click();
      await settle();
      expect(clear.getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(clear);
    });
  });

  it('les cases masquées ne sont pas affichées', async () => {
    TestBed.inject(WorkspaceService).updateBoard(board => {
      board.pages[0].tiles[4].hidden = true;
    });
    await settle();
    expect(tiles().length).toBe(5);
  });

  it('suit les réglages d\'affichage : texte seul, puis image seule avec le texte gardé pour les lecteurs d\'écran', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    workspace.updateSettings(settings => {
      settings.display.tileContent = 'textOnly';
    });
    await settle();
    expect(tile('moi').querySelector('img')).toBeNull();
    workspace.updateSettings(settings => {
      settings.display.tileContent = 'imageOnly';
    });
    await settle();
    expect(tile('moi').querySelector('img')).not.toBeNull();
    expect(tile('moi').querySelector('.tile__text')?.classList.contains('ac-sr-only')).toBe(true);
  });
});

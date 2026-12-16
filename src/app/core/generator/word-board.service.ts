import {inject, Injectable} from '@angular/core';
import {Language} from '../i18n/i18n.service';
import {Board} from '../model/board.model';
import {createTile} from '../model/board-editing';
import {createEmptyBoard} from '../model/starter-board';
import {PictogramService} from '../pictograms/pictogram.service';
import {GridSize, imageWords} from './word-list';

export interface WordBoardRequest {
  profileId: string;
  name: string;
  language: Language;
  words: readonly string[];
  size: GridSize;
  /** Bibliothèque de pictogrammes à préférer ; les autres complètent. */
  library: string | null;
}

export interface WordBoard {
  board: Board;
  /** Nombre de cases qui ont un pictogramme. */
  found: number;
}

/** Générateur de grille : une case par mot, dans l'ordre, avec le pictogramme de même nom. */
@Injectable({providedIn: 'root'})
export class WordBoardService {
  private readonly pictograms = inject(PictogramService);

  /** Prépare la grille sans l'enregistrer. */
  async create({profileId, name, language, words, size, library}: WordBoardRequest): Promise<WordBoard> {
    const candidates = words.map(word => imageWords(word, language));
    const matches = await this.findImages([...new Set(candidates.flat())], language, library);
    const board: Board = {...createEmptyBoard(profileId, language), name};
    const libraries = new Set<string>();
    const tiles = words.map((word, i) => {
      const tile = createTile(i % size.columns, Math.floor(i / size.columns));
      // Le mot tel qu'il est écrit d'abord ; l'infinitif (« mange » → « manger ») en dernier.
      const match = candidates[i].map(text => matches.words.get(text)).find(Boolean) ?? matches.verbs.get(word);
      tile.forms[0].text = word;
      if (match) {
        tile.forms[0].image = {kind: 'library', library: match.library, path: match.path};
        libraries.add(match.library);
      }
      return tile;
    });
    board.pages[0] = {...board.pages[0], ...size, tiles};
    board.metadata.libraries = [...libraries];
    return {board, found: tiles.filter(tile => tile.forms[0].image).length};
  }

  /** Sans paquet de pictogrammes, ou s'il est illisible, les cases gardent leur texte seul. */
  private async findImages(words: string[], language: Language, library: string | null): ReturnType<PictogramService['match']> {
    try {
      return await this.pictograms.match(words, language, library);
    } catch {
      return {words: new Map(), verbs: new Map()};
    }
  }
}

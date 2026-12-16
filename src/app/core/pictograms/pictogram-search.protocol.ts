import {PictogramMatch} from './pictogram-search';

/** Message envoyé au worker de recherche. */
export interface SearchRequest {
  id: number;
  /** Recherche libre, ou liste de mots à trouver à l'identique. */
  query: string | string[];
  /** La liste donne des noms de fichiers, et non des mots. */
  files?: boolean;
  language: string;
  limit: number;
  /** Bibliothèques où chercher, avec l'adresse absolue de leur index. */
  libraries: {id: string; indexUrl: string}[];
}

/** Réponse du worker. */
export interface SearchResponse {
  id: number;
  matches: PictogramMatch[];
  /** Pictogramme de chaque mot trouvé, pour une liste de mots. */
  words?: Map<string, PictogramMatch>;
  /** Pictogramme de l'infinitif de chaque forme conjuguée (français). */
  verbs?: Map<string, PictogramMatch>;
  error?: string;
}

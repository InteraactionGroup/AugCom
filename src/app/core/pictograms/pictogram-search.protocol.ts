import {PictogramMatch} from './pictogram-search';

/** Message envoyé au worker de recherche. */
export interface SearchRequest {
  id: number;
  query: string;
  language: string;
  limit: number;
  /** Bibliothèques où chercher, avec l'adresse absolue de leur index. */
  libraries: {id: string; indexUrl: string}[];
}

/** Réponse du worker. */
export interface SearchResponse {
  id: number;
  matches: PictogramMatch[];
  error?: string;
}

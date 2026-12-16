import {Routes} from '@angular/router';
import {CommunicationPage} from './features/communication/communication.page';
import {NotFoundComponent} from './pages/not-found/not-found.component';

/**
 * Routes de l'application (routage par hash : `/#/…`, l'application étant servie comme
 * fichiers statiques sous `/stable/`).
 * Chaque route déclare un `title` : clé de traduction du titre du document (voir AppTitleStrategy).
 *
 * L'écran de communication est dans le paquet initial (premier affichage le plus rapide) ;
 * les autres pages sont préchargées ensuite, dans les temps libres (IdlePreloadingStrategy).
 */
export const routes: Routes = [
  // Écran principal : la grille de communication, en pleine hauteur.
  {path: '', component: CommunicationPage, title: 'title.communication', data: {fullBleed: true}},
  {path: 'edition', loadComponent: () => import('./features/edition/edition.page').then(m => m.EditionPage), title: 'title.edition', data: {fullBleed: true}},
  {path: 'grilles', loadComponent: () => import('./pages/boards/boards.component').then(m => m.BoardsComponent), title: 'title.boards'},
  {path: 'impression', loadComponent: () => import('./pages/print/print.component').then(m => m.PrintComponent), title: 'title.print'},
  {path: 'profils', loadComponent: () => import('./pages/profiles/profiles.component').then(m => m.ProfilesComponent), title: 'title.profiles'},
  {path: 'reglages', loadComponent: () => import('./pages/settings/settings.component').then(m => m.SettingsComponent), title: 'title.settings'},
  {path: 'donnees', loadComponent: () => import('./pages/data/data.component').then(m => m.DataComponent), title: 'title.data'},
  {path: 'aide', loadComponent: () => import('./pages/help/help.component').then(m => m.HelpComponent), title: 'title.help'},
  {path: 'a-propos', loadComponent: () => import('./pages/about/about.component').then(m => m.AboutComponent), title: 'title.about'},
  // Toute adresse inconnue mène à la page « introuvable » plutôt qu'à une page blanche.
  {path: '**', component: NotFoundComponent, title: 'title.notFound'},
];

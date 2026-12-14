import {Routes} from '@angular/router';
import {DataComponent} from './pages/data/data.component';
import {CommunicationPage} from './features/communication/communication.page';
import {NotFoundComponent} from './pages/not-found/not-found.component';
import {SettingsComponent} from './pages/settings/settings.component';

/**
 * Routes de l'application (routage par hash : `/#/…`, l'application étant servie comme
 * fichiers statiques sous `/stable/`).
 * Chaque route déclare un `title` : clé de traduction du titre du document (voir AppTitleStrategy).
 */
export const routes: Routes = [
  // Écran principal : la grille de communication, en pleine hauteur.
  {path: '', component: CommunicationPage, title: 'title.communication', data: {fullBleed: true}},
  {path: 'reglages', component: SettingsComponent, title: 'title.settings'},
  {path: 'donnees', component: DataComponent, title: 'title.data'},
  // Toute adresse inconnue mène à la page « introuvable » plutôt qu'à une page blanche.
  {path: '**', component: NotFoundComponent, title: 'title.notFound'},
];

import {Routes} from '@angular/router';
import {DataComponent} from './pages/data/data.component';
import {HomeComponent} from './pages/home/home.component';
import {NotFoundComponent} from './pages/not-found/not-found.component';

/**
 * Routes de l'application (routage par hash : `/#/…`, l'application étant servie comme
 * fichiers statiques sous `/stable/`).
 * Chaque route déclare un `title` : clé de traduction du titre du document (voir AppTitleStrategy).
 */
export const routes: Routes = [
  {path: '', component: HomeComponent, title: 'title.home'},
  {path: 'donnees', component: DataComponent, title: 'title.data'},
  // Toute adresse inconnue mène à la page « introuvable » plutôt qu'à une page blanche.
  {path: '**', component: NotFoundComponent, title: 'title.notFound'},
];

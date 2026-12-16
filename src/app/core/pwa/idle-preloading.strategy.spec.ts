import {TestBed} from '@angular/core/testing';
import {signal} from '@angular/core';
import {of} from 'rxjs';
import {WorkspaceService, WorkspaceState} from '../storage/workspace.service';
import {IdlePreloadingStrategy} from './idle-preloading.strategy';

describe('Préchargement des pages', () => {
  const state = signal<WorkspaceState>('loading');

  beforeEach(() => {
    state.set('loading');
    TestBed.configureTestingModule({providers: [{provide: WorkspaceService, useValue: {state}}]});
  });
  afterEach(() => vi.restoreAllMocks());

  it('attend que la grille soit chargée, puis un temps libre du navigateur', () => {
    let idle: IdleRequestCallback | undefined;
    vi.spyOn(window, 'requestIdleCallback').mockImplementation(callback => {
      idle = callback;
      return 1;
    });
    const load = vi.fn(() => of('page'));
    const loaded = vi.fn();
    TestBed.inject(IdlePreloadingStrategy).preload({}, load).subscribe(loaded);
    TestBed.tick();
    expect(idle).toBeUndefined();
    state.set('ready');
    TestBed.tick();
    expect(load).not.toHaveBeenCalled();
    idle!({didTimeout: false, timeRemaining: () => 10});
    expect(loaded).toHaveBeenCalledWith('page');
  });

  it('ne précharge rien si l\'appareil économise les données', () => {
    vi.spyOn(navigator as Navigator & {connection: unknown}, 'connection', 'get').mockReturnValue({saveData: true});
    const idle = vi.spyOn(window, 'requestIdleCallback');
    const load = vi.fn(() => of('page'));
    TestBed.inject(IdlePreloadingStrategy).preload({}, load).subscribe();
    expect(idle).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });
});

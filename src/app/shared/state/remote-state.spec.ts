import { of, throwError, toArray, firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/errors/api-error';
import { isPastLastPage, toRemoteState } from './remote-state';

describe('toRemoteState', () => {
  it('loading → ready', async () => {
    const states = await firstValueFrom(toRemoteState(of({ items: [1], page: 1 })).pipe(toArray()));
    expect(states.map((s) => s.status)).toEqual(['loading', 'ready']);
  });

  it('loading → empty para página sem itens', async () => {
    const states = await firstValueFrom(toRemoteState(of({ items: [] })).pipe(toArray()));
    expect(states.map((s) => s.status)).toEqual(['loading', 'empty']);
  });

  it('loading → error com ApiError', async () => {
    const error = new ApiError({ kind: 'network', status: 0 });
    const states = await firstValueFrom(toRemoteState(throwError(() => error)).pipe(toArray()));
    expect(states[1]).toEqual({ status: 'error', error });
  });

  it('critério de vazio customizável', async () => {
    const states = await firstValueFrom(
      toRemoteState(of({ slots: [] }), (v) => v.slots.length === 0).pipe(toArray()),
    );
    expect(states[1]?.status).toBe('empty');
  });
});

describe('página além do fim (T164)', () => {
  it('marca pastEnd quando pagina > totalPages', async () => {
    const page = { items: [], page: 5, pageSize: 20, totalCount: 21, totalPages: 2 };
    const states = await firstValueFrom(toRemoteState(of(page)).pipe(toArray()));
    expect(states[1]).toEqual({ status: 'empty', pastEnd: true });
  });

  it('encontra os metadados num campo page (ex.: { page, zones })', () => {
    expect(isPastLastPage({ page: { items: [], page: 3, totalPages: 0 }, zones: {} })).toBe(true);
  });

  it('a primeira página vazia é só "vazia"', async () => {
    const page = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 };
    const states = await firstValueFrom(toRemoteState(of(page)).pipe(toArray()));
    expect(states[1]).toEqual({ status: 'empty' });
    expect(isPastLastPage({ items: [], page: 2, totalPages: 2 })).toBe(false);
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';

import plugin from '../index.js';

const albumResult = {
  wrapperType: 'collection',
  collectionId: 1440857781,
  collectionName: 'Ascendancy',
  artistName: 'Trivium',
  artworkUrl100:
    'https://is1-ssl.mzstatic.com/image/thumb/Music/abc/100x100bb.jpg',
  releaseDate: '2005-03-15T08:00:00Z',
  primaryGenreName: 'Metal',
  trackCount: 12,
};
const trackResult = {
  wrapperType: 'track',
  trackId: 1440857782,
  trackName: 'The End of Everything',
  artistName: 'Trivium',
  collectionId: 1440857781,
  collectionName: 'Ascendancy',
  artworkUrl100:
    'https://is1-ssl.mzstatic.com/image/thumb/Music/abc/100x100bb.jpg',
  trackTimeMillis: 101000,
  trackNumber: 1,
  discNumber: 1,
};

const fakeApi = (payload, status = 200) => {
  const calls = [];
  const provider = {};
  const api = {
    Http: {
      fetch: async (url) => {
        calls.push(String(url));
        return new Response(JSON.stringify(payload), {
          status,
          headers: { 'content-type': 'application/json' },
        });
      },
    },
    Providers: {
      register: (value) => {
        Object.assign(provider, value);
      },
      unregister: () => true,
    },
    Logger: { info: () => {} },
  };
  api.Settings = {
    register: () => {},
    get: (id) =>
      id === 'country' ? 'GB' : id === 'size' ? 6000 : undefined,
  };
  return { api, calls, provider };
};

test('registers a metadata provider', () => {
  const { api, provider } = fakeApi({ results: [] });
  plugin.onEnable(api);
  assert.equal(provider.id, 'apple-artwork');
  assert.equal(provider.kind, 'metadata');
  assert.deepEqual(provider.searchCapabilities, ['albums', 'tracks']);
});

test('searchAlbums upgrades the artwork to the requested size', async () => {
  const { api, calls, provider } = fakeApi({ results: [albumResult] });
  plugin.onEnable(api);
  const albums = await provider.searchAlbums({ query: 'trivium ascendancy' });
  assert.equal(albums.length, 1);
  assert.equal(albums[0].title, 'Ascendancy');
  assert.equal(
    albums[0].artwork.items[0].url,
    'https://is1-ssl.mzstatic.com/image/thumb/Music/abc/6000x6000bb.jpg',
  );
  assert.equal(albums[0].artwork.items[0].width, 6000);
  assert.match(albums[0].artwork.items[0].url, /6000x6000bb/);
  assert.equal(albums[0].artwork.items[1].purpose, 'thumbnail');
  assert.equal(albums[0].artwork.items[1].width, 600);
  assert.match(calls[0], /entity=album/);
  assert.match(calls[0], /country=GB/);
});

test('searchTracks carries album artwork and duration', async () => {
  const { api, provider } = fakeApi({ results: [trackResult] });
  plugin.onEnable(api);
  const tracks = await provider.searchTracks({ query: 'trivium' });
  assert.equal(tracks[0].title, 'The End of Everything');
  assert.equal(tracks[0].durationMs, 101000);
  assert.equal(tracks[0].album.title, 'Ascendancy');
  assert.equal(tracks[0].artwork.items[0].width, 6000);
});

test('fetchAlbumDetails returns the collection and its tracks', async () => {
  const { api, provider } = fakeApi({
    results: [albumResult, trackResult],
  });
  plugin.onEnable(api);
  const album = await provider.fetchAlbumDetails(1440857781);
  assert.equal(album.title, 'Ascendancy');
  assert.equal(album.releaseDate.dateIso, '2005-03-15T08:00:00Z');
  assert.deepEqual(album.genres, ['Metal']);
  assert.equal(album.tracks.length, 1);
  assert.equal(album.tracks[0].title, 'The End of Everything');
});

test('throws when Apple Music returns an error', async () => {
  const { api, provider } = fakeApi({}, 500);
  plugin.onEnable(api);
  await assert.rejects(
    () => provider.searchAlbums({ query: 'trivium' }),
    /HTTP 500/,
  );
});

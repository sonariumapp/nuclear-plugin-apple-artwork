const PROVIDER_ID = 'apple-artwork';
const API_BASE = 'https://itunes.apple.com';
const DEFAULT_ARTWORK_SIZE = 3000;

const clampLimit = (limit) => Math.min(Math.max(Number(limit) || 10, 1), 50);
const providerRef = (id) => ({ provider: PROVIDER_ID, id: String(id) });
const artistRef = (name) => ({ name, source: providerRef(name) });

const artworkSize = (api) => {
  try {
    const value = Number(api.Settings.get('size'));
    return Number.isFinite(value) && value >= 600 && value <= 10000
      ? Math.round(value)
      : DEFAULT_ARTWORK_SIZE;
  } catch {
    return DEFAULT_ARTWORK_SIZE;
  }
};

const hiRes = (url, size) =>
  typeof url === 'string'
    ? url.replace(/\/\d+x\d+bb/, `/${size}x${size}bb`)
    : url;

const atSize = (url, size) =>
  typeof url === 'string'
    ? url.replace(/\/\d+x\d+bb/, `/${size}x${size}bb`)
    : url;

const artworkSet = (url, id, size) => {
  const cover = hiRes(url, size);
  const thumb = atSize(url, 600);
  if (!cover) {
    return undefined;
  }
  const source = providerRef(id);
  return {
    items: [
      {
        url: cover,
        width: size,
        height: size,
        purpose: 'cover',
        source,
      },
      ...(thumb
        ? [
            {
              url: thumb,
              width: 600,
              height: 600,
              purpose: 'thumbnail',
              source,
            },
          ]
        : []),
    ],
  };
};

const storeCountry = (api) => {
  try {
    const value = String(api.Settings.get('country') ?? 'US').toUpperCase();
    return /^[A-Z]{2}$/.test(value) ? value : 'US';
  } catch {
    return 'US';
  }
};

const getJson = async (api, path, params) => {
  const query = new URLSearchParams({ country: storeCountry(api), ...params });
  const response = await api.Http.fetch(`${API_BASE}/${path}?${query}`);
  if (!response.ok) {
    throw new Error(`Apple Music request failed: HTTP ${response.status}`);
  }
  return response.json();
};

// Apple's search returns nothing for "artist album" in one term. Retry without
// the artist token, which is how the app builds a query when it has a title.
const search = async (api, params) => {
  const first = await getJson(api, 'search', params);
  if ((first.results ?? []).length > 0) {
    return first;
  }
  const words = String(params.term ?? '').trim().split(/\s+/);
  if (words.length < 2) {
    return first;
  }
  return getJson(api, 'search', {
    ...params,
    term: words.slice(1).join(' '),
  });
};

const mapAlbumRef = (result, size) => ({
  title: result.collectionName ?? 'Unknown album',
  artists: [artistRef(result.artistName ?? 'Unknown artist')],
  artwork: artworkSet(result.artworkUrl100, result.collectionId, size),
  source: providerRef(result.collectionId),
});

const mapTrack = (result, size) => {
  const album = {
    title: result.collectionName ?? 'Unknown album',
    artists: [artistRef(result.artistName ?? 'Unknown artist')],
    artwork: artworkSet(result.artworkUrl100, result.collectionId, size),
    source: providerRef(result.collectionId),
  };
  return {
    title: result.trackName ?? 'Unknown track',
    artists: [artistRef(result.artistName ?? 'Unknown artist')],
    album,
    durationMs: result.trackTimeMillis ?? undefined,
    trackNumber: result.trackNumber ?? undefined,
    disc: result.discNumber ? String(result.discNumber) : undefined,
    artwork: artworkSet(result.artworkUrl100, result.trackId, size),
    source: providerRef(result.trackId),
  };
};

const createProvider = (api) => ({
  id: PROVIDER_ID,
  kind: 'metadata',
  name: 'Apple Music Artwork',
  searchCapabilities: ['albums', 'tracks'],
  albumMetadataCapabilities: ['albumDetails'],

  searchAlbums: async ({ query, limit }) => {
    const data = await search(api, {
      term: query,
      entity: 'album',
      limit: clampLimit(limit),
    });
    const size = artworkSize(api);
    return (data.results ?? [])
      .filter((result) => result.collectionId)
      .map((result) => mapAlbumRef(result, size));
  },

  searchTracks: async ({ query, limit }) => {
    const data = await search(api, {
      term: query,
      entity: 'song',
      limit: clampLimit(limit),
    });
    const size = artworkSize(api);
    return (data.results ?? [])
      .filter((result) => result.trackId)
      .map((result) => mapTrack(result, size));
  },

  fetchAlbumDetails: async (collectionId) => {
    const data = await getJson(api, 'lookup', {
      id: String(collectionId),
      entity: 'song',
      limit: 200,
    });
    const results = data.results ?? [];
    const collection = results.find(
      (result) => result.wrapperType === 'collection',
    );
    if (!collection) {
      throw new Error('Apple Music album not found');
    }
    const size = artworkSize(api);
    const tracks = results
      .filter((result) => result.wrapperType === 'track')
      .map((result) => mapTrack(result, size))
      .map((track) => ({
        title: track.title,
        artists: track.artists,
        durationMs: track.durationMs,
        trackNumber: track.trackNumber,
        artwork: track.artwork,
        source: track.source,
      }));
    return {
      title: collection.collectionName ?? 'Unknown album',
      artists: [artistRef(collection.artistName ?? 'Unknown artist')],
      tracks,
      releaseDate: collection.releaseDate
        ? { precision: 'day', dateIso: collection.releaseDate }
        : undefined,
      genres: collection.primaryGenreName
        ? [collection.primaryGenreName]
        : undefined,
      artwork: artworkSet(collection.artworkUrl100, collection.collectionId, size),
      source: providerRef(collection.collectionId),
    };
  },
});

const plugin = {
  onEnable(api) {
    try {
      api.Settings.register([
        {
          id: 'country',
          title: 'store country',
          description:
            'two-letter itunes storefront (us, gb, de, jp). defaults to us.',
          kind: 'string',
          default: 'US',
        },
        {
          id: 'size',
          title: 'artwork size',
          description:
            'requested cover art size in pixels, 600 to 10000. defaults to 3000.',
          kind: 'number',
          default: DEFAULT_ARTWORK_SIZE,
        },
      ]);
    } catch {
      // older hosts do not expose plugin settings
    }
    api.Providers.register(createProvider(api));
    api.Logger.info('Apple Music Artwork enabled');
  },
  onDisable(api) {
    api.Providers.unregister(PROVIDER_ID);
    api.Logger.info('Apple Music Artwork disabled');
  },
};

export default plugin;

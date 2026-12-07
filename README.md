# Apple Music Artwork

High-resolution album artwork and album details for Nuclear, from the public
iTunes Search API. No account, no API key.

- swaps the 100 px iTunes artwork for the 3000 px version
- album search, track search, and full album details with track list
- requests go only to `itunes.apple.com`, through `api.Http.fetch`

## install

In Nuclear, open the plugin store and install **Apple Music Artwork**. It uses
the `metadata` provider slot; enable it when you want Apple's artwork and
release data instead of another metadata source.

## development

```sh
node --test test/
```

The plugin is plain ESM, no build step. `main` is `index.js`.

## privacy

The plugin sends the search text (artist, album or track name) to Apple. It
does not send a user id, device id or library contents.

## license

AGPL-3.0-only.

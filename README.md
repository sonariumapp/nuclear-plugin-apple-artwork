# apple music artwork

a metadata plugin for sonarium that fetches high-resolution cover art from the
public itunes search api. no account, no api key, no apple music subscription.

- asks apple's cdn for the 3000×3000 artwork instead of the 100×100 thumbnail, plus a 600×600 thumbnail for lists
- uses a configurable two-letter store country (default `US`) and artwork size (default 3000px)
- searches albums and tracks, and returns album details with the full track list
- contacts only `itunes.apple.com`, through `api.Http.fetch`

## install

install **apple music artwork** from the sonarium plugin store, then select it
as the metadata provider when you want apple's artwork and release data. it
does not stream audio; pair it with a streaming provider.

apple returns no results for some `artist + album` queries. the plugin retries
without the artist token, so album titles still resolve.

## development

```sh
node --test
```

plain esm, no build step. the entry point is `index.js`.

## privacy

the plugin sends only the search text (artist, album or track name) to apple.
it does not send a user id, device id, library contents or listening history.

## trademarks

apple music and itunes are trademarks of apple inc. this plugin is not
affiliated with or endorsed by apple.

## license

AGPL-3.0-only.

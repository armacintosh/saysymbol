# SaySymbol

An AAC (augmentative and alternative communication) symbol board that speaks.
Tap symbols to build a sentence, then hear it read aloud with the browser's
speech synthesis.

Live: https://saysymbol-production.up.railway.app

## Features

- Symbol boards with nested categories (Food & drink, Feelings, People, Actions,
  Places, Body & health, Quick phrases, Time) plus a core-word home board.
- Tap-to-speak sentence strip with backspace, clear and full-sentence playback.
- Edit mode: add, rename, recolour and re-order tiles; search a symbol library
  for any tile picture.
- Adjustable voice, rate, pitch, tile size, labels, auto-speak and hold-to-select.
- Boards and settings persist in `localStorage` under `saysymbol:v1`.

## Running locally

Requires Node 20+. There are no dependencies.

```bash
npm start           # serves on http://localhost:8080
PORT=3000 npm start # or pick a port
```

## Symbol providers

By default the server proxies the free, key-less
[Iconify](https://iconify.design) API, preferring pictorial and colourful icon
sets since they read better as AAC symbols.

To use [The Noun Project](https://thenounproject.com) instead, set both:

| variable              | description                      |
| --------------------- | -------------------------------- |
| `NOUN_PROJECT_KEY`    | Noun Project OAuth consumer key   |
| `NOUN_PROJECT_SECRET` | Noun Project OAuth consumer secret |

The server signs requests with two-legged OAuth 1.0a and falls back to Iconify
if a Noun Project lookup fails.

## HTTP API

| route                     | returns                                              |
| ------------------------- | ---------------------------------------------------- |
| `GET /api/config`         | `{ provider }` — `"iconify"` or `"noun-project"`      |
| `GET /api/search?q=&limit=` | `{ query, provider, results[] }`; 400 if `q` is empty |
| `GET /api/resolve?words=a,b` | `{ symbols: { word: symbol } }` — one best match per word |

Results are cached in memory for the life of the process. Anything that is not
an API route or a file in `public/` falls back to `index.html`.

## Layout

```
server.js            zero-dependency Node HTTP server + symbol proxy
public/index.html    app shell
public/styles.css    styling
public/app.js        app logic: boards, sentence strip, speech, editing
public/vocabulary.js default board and tile definitions
```

## Deploying

Railway builds it with Railpack and runs `npm start`; it listens on `PORT`
(default 8080) on `0.0.0.0`.

# Peak Adventure

Sci-fi anime adventure game for Telegram Mini App.

## Current state

- **Phase 1** — story, world lore, characters, chapters and world-map data
  (`docs/story/`, `data/world/`).
- **Phase 2** — Auralis 3D world foundation: real Three.js 3D environment with
  the Peak at the centre and all seven regions placed around it, free orbit
  camera with zoom, and region fly-to navigation. No gameplay systems yet.

## Develop

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production build into dist/
```

## Deploy

The production build in `dist/` is committed so the Python deploy server can
serve it without a Node build step:

- Build command: `pip install -r requirements.txt`
- Start command: `python3 main.py`
- `main.py` serves `dist/` on `$PORT` (default 8000), standard library only.

After changing `src/`, run `npm run build` and commit the refreshed `dist/`.

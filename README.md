# Plinko

Physics-based Plinko ball-drop game using Matter.js.

> Extracted from SHLOTS platform repo.

## Tech Stack

- **Matter.js** -- physics engine
- **SCSS** -- styling (pre-compiled to CSS)
- **Vanilla JS** -- game logic and UI

## Build

No build step required. All files are static and SCSS is pre-compiled.

## Run

Serve the directory with any static file server:

```bash
npx serve .
```

Or use the included Dockerfile:

```bash
docker build -t test-plinko .
docker run -p 8080:80 test-plinko
```

## Integration

Connects to HopperRGS via the GDK client library (`shared/gdk-client.js`).

## Configuration

See the `game.Init()` call in `index.html` for available options (language, currency, dark mode, betting limits, server-side validation, etc.).

## Environment Variables

Copy `.env.example` to `.env` and configure:

```
RGS_URL=http://localhost:5001
```

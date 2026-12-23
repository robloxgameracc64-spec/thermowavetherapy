# thermowavetherapy

Local, ad-free copy of thermowavetherapy.com — the **Quasar** browser-in-a-browser
(Games, AI chat, Music, Movies, Userscripts, proxy) — plus a Google Sites embed
that points at it through an ngrok tunnel.

## What is here

| Path | What it is |
|---|---|
| `site/` | The mirrored Quasar front-end. Served as-is. |
| `tools/serve.mjs` | Node server: static files + `/api/*` proxy + `/ws/` Wisp tunnel to upstream. |
| `start.ps1` / `start.bat` | Starts `serve.mjs` and exposes it with `ngrok`. |
| `embed.json` | Public tunnel URL (reference copy; `sites-embed.html` and `start.ps1` hardcode the same host). |
| `sites-embed.html` | Paste this whole file into Google Sites: Insert -> Embed -> Embed code. Points at `https://splice-arrogance-spider.ngrok-free.dev`. |
| `embed-test.html` | Local mock of the Sites iframe for testing `sites-embed.html`. |

## Run it locally

```powershell
node tools/serve.mjs site 5178
```

Then open <http://localhost:5178>.

## Run it for the embed (server + ngrok)

```powershell
.\start.bat
```

That runs `serve.mjs` on port 5178 and `ngrok http --url=splice-arrogance-spider.ngrok-free.dev 5178`
in front of it. The tunnel URL is whatever `embed.json` says (`url`). With a
free ngrok static domain the URL never changes, so the embed keeps working
across restarts.

The embed does not host Quasar itself: Quasar needs its own HTTPS origin for
ES modules, a service worker (the proxy) and the `/api` + `/ws` passthrough.
So `sites-embed.html` is an iframe pointing at the tunnel URL. To change the
tunnel URL, edit `TUNNEL` in `sites-embed.html` and `url` in `embed.json`,
then repaste the embed in Sites.

## How it works

- `site/` is front-end only. Catalogs and media come from the upstream API via
  `serve.mjs` (`/api/*` and `/cdn-cgi/*`), and the browser proxy's Wisp
  WebSocket (`/ws/`) is tunnelled to upstream.
- Service workers register against the site origin: `/b0faf3bc.js` (Quasar
  proxy, scope `/`) and `/api/game-assets-sw.js` (game assets, scope `/api/g/`).
- If `thermowavetherapy.com` goes away, catalogs/media stop; the shell keeps
  working. Point elsewhere with `$env:UPSTREAM="https://example.com"`.

## Notes

- The mirrored JS, CSS, WASM and fonts — including the commercial `Greycliff CF`
  font — are the original authors' work. Local copy for study, not for
  redistribution.
- Free ngrok shows a one-time "Visit Site" interstitial per browser on the
  tunnel domain; after that the iframe loads normally.

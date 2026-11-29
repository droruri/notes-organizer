# Keep-alive fix — in simple words

**In one sentence:** The API took ~29 seconds to start after sleeping, so Render gave up waking it
and the morning keep-alive pings got `503`. We now load the heavy `jsdom` library only when a link
preview needs it, so startup is about twice as fast.

## The flow after the change

```mermaid
flowchart TD
    A["cron-job.org pings /health at 07:00"] --> B[Render wakes the sleeping API]
    B --> C["npm start (tsx src/server.ts)"]
    C --> D["Load modules, without jsdom"]:::new
    D --> E["Server listening (~2x sooner)"]:::new
    E --> F["200 OK, API stays awake all day"]
    G[User pastes a link] --> H["parsePage loads jsdom on first use"]:::new
    H --> I[Link preview card]
    classDef new fill:#d4f8d4,stroke:#2a8a2a,stroke-width:2px
```

Green = changed by this fix.

## Why the job failed

**Today:** The API runs on Render's free tier, which puts it to sleep after 15 idle minutes. At
night (23:00–07:00) nothing pings it, so it sleeps. The 07:00 ping has to wake it up. Waking means
starting the server from scratch, which took ~29 seconds. Render's limit for waking is about the
same, so it answered `503` with the header `x-render-routing: hibernate-wake-error`, meaning "I
couldn't wake it". cron-job.org also stops waiting at 30 seconds.
**After the change:** Startup is about twice as fast, so the wake should finish inside Render's limit.
**Example:** On Nov 28 every ping from 07:00 to 13:00 got `503`. Render's logs show the server
didn't start at all until 13:45, when someone opened the app in a browser. On Nov 25 and 26 the server
also started only when someone opened the app (08:32 and 08:47), not at 07:00. After many failures
in a row, cron-job.org **disabled** the job.
**What we gain:** The keep-alive should do its job, so the first person to open the app in the
morning doesn't wait half a minute.

## Load `jsdom` only when needed

**Today:** `jsdom` (a library that simulates a web page, used to read link previews) was imported at
the top of `apps/api/src/domain/links/preview.ts`. That's over half of the startup time, paid on
every boot even if nobody previews a link.
**After the change:** `parsePage` loads `jsdom` with `await import('jsdom')` the first time it runs.
`parsePage` is now `async`, and its two callers in the same file `await` it.
**Example:** Locally, starting the API with an empty cache dropped from 0.63 s to 0.30 s. Applying
the same ratio to Render's ~29 s gives about 14 s.
**What we gain:** A faster cold start. Link previews work the same. Only the first one after a wake
takes a moment longer.

## What is NOT changing

- The cron schedule (every 14 minutes from 07:00 to 23:00, plus the daily deep check).
- The `/health` route and the Render service settings.
- What link previews return.

## Watch out for

- The ~14 s on Render is an estimate. It's confirmed only after a deploy and the next morning's cold start.
- The cron-job.org job is disabled. Re-enable it (or re-run `scripts/deploy-hosted.sh`, which turns
  disabled jobs back on).
- If waking still fails, the next step is compiling the API ahead of time instead of running it
  through `tsx` at startup.

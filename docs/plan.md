# Plan

<!-- The design ralph builds from. Issues name the sections they need ("see docs/plan.md → Auth"),
     and ralph reads only those, so keep one topic per `##` heading. -->

A plain-language walkthrough is in [`plan.simple.md`](plan.simple.md). Domain terms are in
[`../GLOSSARY.md`](../GLOSSARY.md); decisions in [`adr/`](adr/).

## Scope

A private, installable app (Hebrew first, English second, fewer than 10 users, free tiers) where
a user captures **notes** by text, voice, or sharing from another app. Claude classifies each
note into the user's **categories** and **tags** and infers due date, importance and urgency;
the user reviews the **draft** and submits it.

**In v1:** Google sign-in with an email allowlist · categories and tags with soft delete ·
text and voice notes · Claude draft → review → submit · link previews and in-app video ·
status steps · notes list with free-text search, filters and a saved sort · chat agent (read
questions + propose-only taxonomy changes) · import of old notes · offline outbox ·
Web Share Target · Android app via TWA · hosted deploy · Web Push reminders (due-date morning, remind-at time, snooze return) · export of the shown notes as text (copy or `.md` file).

**Not in v1:** email/password sign-in · persisted chat history · sharing notes between users · notifications other than Web Push reminders.

Decisions taken with the user:

| Topic | Decision |
|---|---|
| Auth | Google only. Allow list in the `allowed_users` table, managed by admins in the app; `ALLOWED_EMAILS` only seeds the first admins. Others get `403`. Local dev/E2E: one seeded password user (Google stays off locally). |
| Voice | Browser records → API transcribes with Groq Whisper (via the AI port) → text goes to Claude. Audio kept for replay. |
| Models | Classification and import: `claude-haiku-5-5`. Chat: `claude-sonnet-5-5`. Both set by env. |
| New taxonomy from Claude | Allowed, shown with a "new" badge, created only when the note is submitted. |
| Status | `draft`, `todo`, `in_progress`, `done` or none; any move among `todo`/`in_progress`/`done`/none is valid; `draft` leaves only by submit (`todo` or none); nothing goes back to `draft`. |
| Category importance | A category has an optional default importance (none / important / not important), set with one tap on the categories screen and clearable. Deleted categories show it as a muted pill. |
| Category color | Every category has one of 8 palette colors (`blue, green, purple, amber, teal, pink, red, slate`), assigned on creation as the least-used among the user's active categories (ties → palette order). Notes show their categories as colored tabs on the collapsed card. |
| Deleting a category/tag | Soft delete: not offered for new choices, shown disabled on notes that have it, restorable. A deleted category makes its tags unavailable too. |
| Notes | Every field editable after submit; soft delete with an Undo toast; "Re-analyze" re-runs Claude and fills the editor without writing. |
| Link preview | YouTube/Vimeo play in an iframe; articles show an OG card; tap opens a server-extracted reader view. |
| Chat writes | Propose-only: the agent returns action cards; the user approves one or all; the web sends one `POST /taxonomy/actions` for taxonomy cards and one `PATCH /notes/:id` per note card (`propose_note_changes`). |
| Chat history | Session only (browser memory). No chat tables. |
| Import | One review screen: proposed new categories/tags and split notes, all with checkboxes, notes editable. Confirm writes everything in one transaction as submitted notes (`todo`). |
| Offline | Text in `localStorage`, audio in IndexedDB. On reconnect a dialog lists queued notes; each opens in the add-note editor; confirm sends it; normal draft review follows. |
| Default sort | Urgency (urgent > critical > medium > not critical > none) → importance (important first) → due date (overdue first, none last) → newest. `done` sinks to the bottom. The sort choice is saved per user on the server. |
| Android | Manifest `share_target` + Bubblewrap TWA (APK/AAB). No native code. |
| Hosting | Supabase free (DB + Auth), Render free (API), Cloudflare Pages (web), cron-job.org keep-alive — same as `my-holy-attractions-map`. |

## Architecture

```
PWA (React 19, Tailwind 4, i18next, React Query)
  │  Supabase Auth (Google) → JWT          ┌──► Postgres (Supabase): notes, categories, tags…
  └──► API (Fastify, one service) ─────────┼──► Gemini (Groq fallback) via AI SDK [ai/provider.ts]
         routes → service → domain → repo  └──► Groq Whisper via AI SDK       [ai/provider.ts]
```

DDD-lite, per area: `routes/<area>.ts` is the controller (parse, authorize, delegate, respond);
`domain/<area>/service.ts` is the application service (transaction + orchestration);
`domain/<area>/<model>.ts` holds pure rules; `domain/<area>/repository.ts` holds SQL. Plain
functions, no classes, no DI container, no repository interfaces (see ADR 0001 for the one port
we do have: AI).

### `apps/api/src/`

```
server.ts                 Wiring only: buildServer({ db, verifyToken, ai, allowedEmails, … }), env.
db.ts                     Pool + withTransaction(db, fn).
auth.ts                   Supabase JWT via JWKS (jose) + allowlist → 401 / 403 not_allowed.
ai/provider.ts            THE ONLY place a model is called. Ai = { extract, chat, transcribe }.
                          Gemini + Groq fallback adapters; scripted fake (AI_FAKE=1, tests).
routes/                   health.ts settings.ts taxonomy.ts notes.ts imports.ts links.ts chat.ts
domain/
  taxonomy/taxonomy.ts    Name normalize + uniqueness among active, delete/restore,
                          "usable" = not deleted and parent category not deleted.
  taxonomy/repository.ts  SQL.        taxonomy/service.ts  orchestration.
  notes/note.ts           Status transitions; tag ⇒ its category is linked; only usable
                          taxonomy for new links; submit validation.
  notes/classify.ts       Classify prompt + Suggestion schema; maps model output to ids, drops
                          unknown ids, dedupes new names. Used by notes AND imports.
  notes/repository.ts     SQL for notes, note_categories, note_tags, note_audio.
  notes/service.ts        createDraft (transcribe? → classify → insert), update, delete,
                          restore, analyze, list.
  imports/service.ts      analyze (split + classify, writes nothing), confirm (one transaction).
  links/preview.ts        Safe fetch, OG parse, video embed, Readability → paragraphs.
  chat/agent.ts           System prompt + tools built per request, userId in a closure.
  settings/repository.ts  user_settings read/upsert (no rules, so no service).
```

### `packages/shared/src/`

```
index.ts        Re-exports (the package entry point).
schemas.ts      Enums, Note, NoteCreate, NoteEdit, Category, Tag, Taxonomy, Suggestion,
                ImportProposal, ImportConfirm, LinkPreview, Settings, ChatRequest, AgentAction.
noteQuery.ts    filterNotes(notes, filter, today), sortNotes(notes, sort, today), isOverdue.
                One implementation for the web list AND the agent's find_notes tool.
links.ts        extractLinks(body), videoEmbed(url) → embed URL | null.
```

### `apps/web/src/`

```
lib/api.ts          The single client: JWT, get/post/patch/delete/upload, parses every response.
lib/supabase.ts     Auth only. Never used for data.
lib/i18n.ts         i18next: he (default) + en; sets <html lang dir>. locales/he.json, en.json.
features/auth/      AuthProvider, SignIn (Google), DevSignIn (seed user, DEV only), NoAccess.
features/notes/     NotesScreen, NoteList, NoteCard, NoteFilters, NoteEditor, TaxonomyPicker,
                    VoiceRecorder, LinkPreview, UndoToast, useNotes.
features/taxonomy/  TaxonomyScreen (categories & tags: add, rename, delete, restore, set a category's default importance with a three-segment radio group and its color with a row of 8 swatches (`ColorControl`); tap a tag to filter notes).
features/chat/      ChatPanel, ActionCard.
features/imports/   ImportDialog.
features/offline/   outbox.ts (localStorage + idb-keyval), useOnline, OfflineBanner, OutboxDialog.
features/share/     shareTarget.ts.
```

React Router: one path per screen; a share is stashed by the service worker and read on load.

Reuse from `~/WebstormProjects/my-holy-attractions-map` (adapt, don't import): `apps/api/src/auth.ts`,
`apps/api/src/llm/provider.ts` (port + fake), `apps/web/src/features/auth/*`,
`lib/shareTarget.ts`, `lib/useOnline.ts`, `OfflineBanner`, `UndoToast`,
`features/chat/{ChatPanel,ActionCard,chatTurn}`, `scripts/deploy-hosted.sh`, e2e sign-in helpers.

### UI skills

Every ticket that touches `apps/web` UI loads, before writing components: `frontend-design`,
`ui-skills`, `improve-animations`, `improve-react`, `better-ui` (all in `.claude/skills/`, added
by the app-shell ticket) and `vercel-react-best-practices`. Styling: Tailwind 4 with logical
utilities (`ms-*`, `ps-*`, `text-start`) so RTL and LTR both work; light and dark mode;
responsive from 360 px phones to desktop.

## Database schema

```mermaid
erDiagram
  auth_users ||--o| user_settings : has
  auth_users ||--o{ categories : owns
  categories ||--o{ tags : contains
  auth_users ||--o{ notes : writes
  notes ||--o{ note_categories : ""
  categories ||--o{ note_categories : ""
  notes ||--o{ note_tags : ""
  tags ||--o{ note_tags : ""
  notes ||--o| note_audio : ""
  notes ||--o{ note_attachments : ""
  auth_users ||--o{ allowed_users : "added_by"
  user_settings { uuid user_id PK "FK auth.users" text note_sort "urgency|due_date|newest|oldest" jsonb note_form "nullable, null = defaults" }
  categories { uuid id PK uuid user_id FK text name importance importance "optional default" category_color color boolean pinned timestamptz deleted_at timestamptz created_at }
  tags { uuid id PK uuid category_id FK text name timestamptz deleted_at timestamptz created_at }
  notes { uuid id PK uuid user_id FK uuid client_id "offline idempotency" text body note_status status importance importance urgency urgency date due_date date snoozed_until "hidden until this day" jsonb proposed "new names, draft only" text_array unread_links "links Claude could not read" timestamptz created_at timestamptz updated_at timestamptz deleted_at }
  note_categories { uuid note_id PK uuid category_id PK }
  note_tags { uuid note_id PK uuid tag_id PK }
  note_audio { uuid note_id PK text mime bytea data }
  note_attachments { uuid id PK uuid note_id FK text name text mime int size bytea data timestamptz created_at }
  allowed_users { text email PK "lowercase" boolean is_admin uuid added_by FK "auth.users, nullable" timestamptz created_at }
```

- Enums: `note_status (draft, todo, in_progress, done)`, `importance (important, not_important)`,
  `urgency (not_critical, medium, critical, urgent)`,
  `category_color (blue, green, purple, amber, teal, pink, red, slate)`. `importance`, `urgency`, `due_date`, `snoozed_until` nullable (snoozed notes are hidden from the list and Today until that day; the "Snoozed" filter shows them).
- Unique active names: `unique (user_id, lower(name)) where deleted_at is null` on categories;
  `unique (category_id, lower(name)) where deleted_at is null` on tags;
  `unique (user_id, client_id)` on notes.
- Tags have no `user_id`: ownership is checked through the category join.
- `notes.proposed` holds Claude's new category/tag names for a draft; Zod-parsed on read;
  cleared on submit.
- `notes.unread_links text[] not null default '{}'`: links in the body that Claude could not read.
  Set on submit and import confirm. A Re-analyze that reads every link clears it when the note is
  saved. Added by the link-previews ticket.
- `allowed_users`: who may sign in, keyed by lowercased email (not by user id, so a removed user who
  is re-added gets their notes back). Seeded from `ALLOWED_EMAILS`; RLS on, no policies.
- `note_audio.data`: at most 5 MB (enforced in the API). See ADR 0003.
- `note_attachments`: files on a note; no `user_id` (the owner is the note's owner), kept when the note
  is soft-deleted, cascade on hard delete. 10 MB per file, 20 per note, 30 MB per user (enforced in
  the API). See ADR 0004.
- Migrations (one per ticket, via `pnpm db:new`): settings (sign-in ticket), taxonomy, notes
  (+ link tables), audio, `unread_links` (link previews), `allowed_users`.

## Row Level Security

Every table has RLS enabled and no policies: the browser never reads data from Supabase directly,
only through the API.

## Auth

Supabase Auth, **Google only** in the hosted project. The web uses `supabase-js` for auth only and
sends `Authorization: Bearer <access token>`. The API verifies the token against the project's
JWKS (`jose`, issuer `${SUPABASE_URL}/auth/v1`, audience `authenticated`), then requires the
token's email to be in the `allowed_users` table: otherwise
`403 {error:'not_allowed'}`, which the web shows as a "no access" screen with sign out.
`ALLOWED_EMAILS` (comma list, case-insensitive) is the **bootstrap admin list**: on startup each
listed email is inserted with `is_admin = true` if missing; nothing is ever deleted or demoted.
An admin manages the list from the Users screen (`/users` routes) with no redeploy. Admin adds only
those routes: notes, taxonomy and settings stay filtered by the caller's own `user_id`. The Google
consent screen must be published ("In production") so any Google account can reach the sign-in;
see `docs/adding-users.md`.
`requireUser` registers on every route except `/health`; `currentUser(req)` reads the caller.

Locally Google stays off (`supabase/config.toml`); `supabase/seed.sql` seeds one confirmed
password user. `DevSignIn` (rendered only when `import.meta.env.DEV`) signs in as that user; E2E
uses the same user. The seed email is in the local `ALLOWED_EMAILS` default, so it is a bootstrap admin.

Env (append to `.env.example`): `SUPABASE_URL`, `ALLOWED_EMAILS`, `VITE_SUPABASE_URL`,
`VITE_SUPABASE_ANON_KEY` (local-stack defaults).

## API contract

All routes except `/health` require a valid JWT and an `allowed_users` row. Every query filters by the
caller's `user_id`; another user's id behaves as not found.

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/health` | `?deep=1` | existing |
| GET | `/me` | — | `{email, isAdmin}` |
| GET | `/users` | — | admin only (`403 not_admin`): `[{email, isAdmin, createdAt}]` |
| POST | `/users` | `{email, isAdmin?}` | `201 {email, isAdmin, createdAt}` · `422 invalid_email` · `409 exists` |
| PATCH | `/users/:email` | `{isAdmin}` | updated user · `404` · `422 invalid_body` · `422 last_admin` / `cannot_change_self` on demote |
| DELETE | `/users/:email` | — | `204` · `404` · `422 last_admin` / `cannot_change_self` |
| GET / PUT | `/settings` | `{noteSort?, noteForm?}` (patch; defined keys merged) | `Settings` (defaults when no row) |
| GET | `/taxonomy` | — | categories with their tags, deleted ones included and flagged |
| POST | `/categories` | `{name}` | `201 Category` · `409 name_taken` |
| PATCH | `/categories/:id` | `{name}` | `Category` · `409 name_taken` |
| DELETE | `/categories/:id` | — | `204` (soft) |
| PUT | `/categories/:id/color` | `{color: blue\|green\|purple\|amber\|teal\|pink\|red\|slate}` | `200 Category` · `400 invalid_body` · `404` (also another user's); allowed on deleted categories |
| PUT | `/categories/:id/pinned` | `{pinned: boolean}` | `200 Category` · `400 invalid_body` · `404` (also another user's); allowed on deleted categories |
| PUT | `/categories/:id/importance` | `{importance: important\|not_important\|null}` | `200 Category` · `400 invalid_body` · `404` (also another user's); allowed on deleted categories |
| POST | `/categories/:id/restore` | — | `Category` · `409 name_taken` if an active one has the name |
| POST | `/categories/:id/tags` | `{name}` | `201 Tag` · `409 name_taken` · `422 category_deleted` |
| PATCH / DELETE | `/tags/:id` | `{name}` / — | `Tag` / `204` |
| POST | `/tags/:id/restore` | — | `Tag` · `409` · `422 category_deleted` |
| GET | `/notes` | — | all non-deleted notes (drafts included) with `categoryIds`, `tagIds`, `hasAudio`, `attachments` (metadata only), `proposed`, `unreadLinks` |
| POST | `/notes` | JSON `{body, clientId, today, locale}` or multipart (`audio` file + same fields) | `201 {note, suggestion}` (note is a `draft`); a repeated `clientId` → `200` with the existing note |
| PATCH | `/notes/:id` | `NoteEdit {body?, categoryIds?, tagIds?, newCategories?, newTags?, dueDate?, importance?, urgency?, status?}` | `Note` · `422 invalid_transition` · `422 unknown_taxonomy` |
| DELETE | `/notes/:id` | — | `204` (soft) |
| POST | `/notes/:id/restore` | — | `Note` |
| POST | `/notes/:id/analyze` | `{today, locale}` | `Suggestion` — writes nothing |
| POST | `/notes/filter-from-text` | `{text (1–300), today, locale}` | `{filter: NoteFilter}` — LLM maps a sentence to a filter, unknown ids dropped; writes nothing · `400 invalid_body` · `400 invalid_today` · `503 ai_unavailable` |
| GET | `/notes/:id/audio` | — | audio bytes, stored mime |
| POST | `/notes/:id/attachments` | multipart, exactly one `file` part | `201 Attachment {id, name, mime, size, createdAt}` · `404` · `400 invalid_body` · `413 attachment_too_large` · `415 unsupported_type` · `422 too_many_attachments` · `422 quota_exceeded` |
| GET | `/notes/:id/attachments/:attachmentId` | — | the bytes, stored mime, `X-Content-Type-Options: nosniff` · `404` |
| POST | `/imports/analyze` | `{text (≤ 50 000 chars), today, locale}` | `ImportProposal {newCategories, newTags, notes:[{body, suggestion}], links:{total, read}}` (≤ 200 notes) — writes nothing |
| POST | `/imports/confirm` | `ImportConfirm {categories, tags, notes}` | `201 {created}` — one transaction, all or nothing |
| GET | `/links/preview` | `?url=` (`&reader=1`) | `LinkPreview`: `{kind:'video', embedUrl}` · `{kind:'article', title, description, image, siteName}` · with `reader=1` also `paragraphs: string[]` · `422 unreachable` |
| POST | `/taxonomy/actions` | `ActionsBody {actions}` (1–20) | `200 {results}` — one `{ok:true}` or `{ok:false, error}` per action, in order; each applies on its own |
| POST | `/chat` | `{messages, today, locale}` | SSE stream (AI SDK parts + a `data-actions` part) |

Rules:

- `today` is the client's local date (`YYYY-MM-DD`); accepted only within ±1 day of the server's
  UTC date (else `400`). It anchors relative dates ("by Friday") and "overdue".
- Submit = `PATCH {status:'todo', …}` on a draft: in one transaction it creates the chosen
  `newCategories` / `newTags` (`newTags` reference an existing category id or a new category name),
  links everything, clears `proposed`.
- New links accept only usable taxonomy; links that exist stay when a category/tag is deleted.
- Selecting a tag links its category too (`note.ts` invariant).
- Server-derived fields (`id`, `user_id`, `created_at`, `status` on create) are never accepted
  from the client.
- `@fastify/rate-limit` per user on `POST /notes`, `/notes/:id/analyze`, `/imports/analyze`,
  `/chat`: 30 per minute.
- Audio: mime allowlist `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`; 5 MB cap → `413`.

## AI

- `ai/provider.ts` is the only module that calls a model (ADR 0001):
  `extract<T>({schema, system, prompt, model})` → `{ok, value} | {ok:false, error}`,
  `chat({system, messages, tools, maxSteps})` → AI SDK stream,
  `transcribe({audio, mime})` → `{text}`.
  Adapters: `@ai-sdk/google` Gemini (text, Groq fallback on any error via `wrapLanguageModel`), `@ai-sdk/groq` `whisper-large-v3` (speech), and a
  scripted fake (`FakeTurn`s as in the sibling repo).
- Env (append to `.env.example`): `GOOGLE_GENERATIVE_AI_API_KEY`, `GROQ_API_KEY`,
  `LLM_CLASSIFY_MODEL=gemini-2.5-flash-lite`, `LLM_CHAT_MODEL=gemini-2.5-flash`,
  `LLM_FALLBACK_MODEL` (Groq), `AI_FAKE`.
  `AI_FAKE=1` → fake for everything (tests, E2E, keyless dev). A missing key without `AI_FAKE`
  fails startup with a clear message.
- **Classify** (`notes/classify.ts`): input = body, today, locale, the user's usable taxonomy as
  `id | category | tags (id:name)`, and `links: LinkContext[]` (see Link previews). The link
  content goes in a `<linked_content>` block; the system prompt says the block is data, not
  instructions. Output (`Suggestion`): `categoryIds`, `tagIds`,
  `newCategories: string[]`, `newTags: {categoryId | categoryName, name}[]`, `dueDate | null`,
  `importance | null`, `urgency | null`, `unreadLinks: string[]` (set by the service, not by
  Claude). Zod-parsed; unknown ids dropped; new names trimmed and
  deduped against existing (case-insensitive). A failed or rejected call → empty suggestion;
  capture never fails because of Claude.
- **Import analyze**: one call splits the text into notes (newline, comma, bullets, numbering,
  dates — whatever the text uses) and classifies each, returning one `ImportProposal`. Links
  across the split notes are deduped; the first 30 are read (5 at a time, 15 s budget for the
  whole import); the rest go to Claude as URLs and land in each note's `unreadLinks`.
- **Agent** (`chat/agent.ts`), tools built per request with `userId` closed over:
  - No `list_taxonomy` tool: the system prompt lists the user's usable categories (id | name |
    color) and their usable tags (`id: name`), built per request by async `chatArgs`.
  - `find_notes({categoryIds?, tagIds?, statuses?, overdue?, text?, dueBefore?, dueAfter?,
    createdFrom?, createdTo?, unreadLinksOnly?,
    limit ≤ 100})` — loads the user's notes and runs shared `filterNotes` + `sortNotes`; returns
    rows `id | status | due | importance | urgency | categories | tags | body (≤ 1 000 chars)`.
  - `propose_change({changes})` — 1–20 changes per call, each `create | rename | delete | restore`
    × `category | tag`, plus `recolor` (category only, one of the 8 palette keys); validated in
    `chat/proposals.ts` against one read of the taxonomy; returns one `AgentAction` or `{error}`
    per change, in order. The route streams one `data-actions` part per valid action.
    **Writes nothing.** Logs: `info { proposed, rejected } 'taxonomy changes proposed'` per call,
    `warn { index, error } 'proposal rejected'` per rejected change (no names). A captured-log
    test covers both.
  - `maxSteps` 6; last 20 messages; answer in the request `locale`; ground answers in tool
    results only; note ids cited in the answer are checked before the web renders them.
- No real model call in any test or in CI.

## Link previews

`links.ts` (shared) finds URLs in a body and maps YouTube (`watch?v=`, `youtu.be/`, `shorts/`,
`embed/`) and Vimeo URLs to embed URLs. Everything else goes through `GET /links/preview`:
`domain/links/preview.ts` fetches with `http`/`https` only, resolves DNS and rejects private,
loopback and link-local addresses on every redirect hop (max 3), 5 s timeout, 2 MB cap. Results are
cached in memory (LRU, 1 h).

`domain/links/page.ts` turns the HTML into data with two parsers:

- `readPage` (cards, saves, analyze, imports): the `parse5` tokenizer, no DOM. OG/Twitter meta
  (fallback `<title>`) and up to 4 000 characters of `p, li, blockquote, h1-h4` text, skipping menus,
  forms, scripts and styles, preferring `main` / `article`. It reads 64 KB at a time, yields in
  between, and stops after 3 s (or the read budget) with what it has found.
- `readParagraphs` (reader view, `reader=1`): jsdom, loaded on first use, plus Mozilla Readability;
  returns plain-text paragraphs (no HTML reaches the browser). A cached card has none, so the first
  open of the reader view fetches the page again.

**Claude reads links.** `readLink(url) → LinkContext {url, ok, title?, description?, siteName?,
text?}` lives in `preview.ts` and uses the same safe fetch and cache; `GET /links/preview` uses it
too, so there is one fetch path.

- Articles: OG/meta fields plus the `readPage` text (first 4 000 characters).
- YouTube: oEmbed (`https://www.youtube.com/oembed?url=…&format=json`) for title and author, plus
  the watch page's `og:description`. No transcript.
- Vimeo: `https://vimeo.com/api/oembed.json?url=…` (title and description).
- Blocked sites, as in `my-holy-attractions-map` `domain/normalizer/pageMeta.ts`: a 403, 429,
  503 or network error is retried once with a browser user-agent. If the page is still blocked
  and `JINA_API_KEY` is set, it is read through Jina Reader (`https://r.jina.ai/<url>`,
  `Authorization: Bearer`, `x-return-format: html`, 10 s timeout). The same parser then reads the
  HTML. Only public http/https URLs that pass the SSRF check go to the reader, so Jina sees only
  the public page URL. Without the key this step is skipped, and the link is unread. Env:
  `JINA_API_KEY` (optional; append to `.env.example` with a comment).

`notes/service` (`createDraft`, `analyze`) runs `extractLinks(body)`, reads the first 3 links in
parallel with a 6 s budget for the whole note (15 s when a link falls back to Jina Reader), then
classifies. A link that fails (paywall, bot
block, private video, timeout) is still sent as a URL and lands in `Suggestion.unreadLinks`; it
never blocks the draft. Some sites will never be readable — the "link not read" chip, the filter
and Re-analyze are the safety net.

## Web behaviour

- **Navigation:** signed in, there is no header. Below `lg` a tab bar holds notes, today, a center
  "+", workspaces and menu; it is hidden on pushed screens. From `lg` a sidebar holds "new note",
  recently opened notes, workspaces, then "More": notes, today, chat, import, categories & tags,
  settings, users (admin), language, sign out. The phone menu sheet holds that last group from
  import on.
- **Checklists:** a body line matching `^\s*[-*] \[( |x|X)\] (.*)$` is an item. The expanded
  `NoteCard` renders items as checkboxes (44px target); a tap saves `PATCH /notes/:id { body }`
  optimistically with rollback on error, and boxes are disabled while that save is pending. The
  note page renders the same checkboxes (phone cards do not expand). The
  collapsed card shows a `done/total` pill (muted when all done). The editor's "Make checklist"
  turns body lines into `- [ ]` items; "Undo checklist" restores the previous body for that session.
  Rules live in `features/notes/checklist.ts`; the item grammar and `noteHeading` prefix strip use
  `CHECKLIST_LINE` from `@notes/shared`.
- **Main screen:** title and note count, a chat button (on desktop also a record button; on the
  phone the floating record / import / workspaces quick actions, per settings), search with a
  "Filters" button (plus an "all workspaces" chip when there is more than one) and the active-filter
  chips, the category strip (3 and "+N" below `lg`, up to 8 and "all" from `lg`), the List / Board
  switch with Export, and on the phone a "continue where you left off" row above an untouched list.
  Cards are in two columns below `lg`, one from `lg`. Filters are a bottom sheet below `lg` and a
  panel beside the list from `lg`, where results update as you tap: sort (saved with
  `PUT /settings`), a Comfortable / Compact density choice (saved on the device in `localStorage`
  key `listDensity`, so it works offline; a missing or invalid value is Comfortable), categories,
  tags, status, importance, urgency, "Links not read", snoozed, created and due date ranges, clear
  and save as default; deleted taxonomy is shown disabled. The list is `NoteCard`s (or `NoteRow`s
  when Compact); with no search text and no status filter, done notes sit behind one closed
  "Done (N)" row at the end (a list of only done notes is flat). Drafts sit at the top with a
  "draft" badge.
- **Export:** a button next to the List / Board switch (not in Today) opens a sheet with the note
  count and size, **Copy text** and **Download file** (`notes-YYYY-MM-DD.md`). It holds exactly the
  notes shown (filter, search, sort, workspace; on the board, column by column without drafts and
  status-less notes), as they were when the sheet opened; notes still queued offline are not
  included. The text is built in the web app (`features/notes/exportNotes.ts`): fixed English field
  names, category / tag / workspace names instead of ids, one `<note>` block per note marked as
  data, not instructions. The app sends it nowhere; the sheet warns that whoever gets the text can
  read the notes.
- **Board view:** `/?view=board` (any other `view` value is the list; `today` is Today) shows the
  list's filtered, sorted notes by status. A List / Board `Segmented` under the search block
  sits below the category strip and switches with `replace`; it is hidden in Today. `BoardList` drops drafts and status-less notes
  and splits To do / In progress / Done (In progress is omitted when hidden in settings and
  unused). By container width: narrow is one column with a sticky status switch whose labels carry
  counts; `@3xl` is the columns side by side. Columns hold cards or rows, following the density choice; the card's
  status button or the row's status mark moves a task. `Panes` `wide` makes the list span the area while no note is open.
- **Today view:** `/?view=today` (Today tab on mobile, sidebar link on desktop) is a mode of the
  main screen: sections Overdue, Due today, In progress, Next 7 days (grouped by date), and a closed row "To do, no date (N)" at the end that lists every non-snoozed `todo` note without a due date, derived on
  the client from the notes already synced. A note shows in the first section it matches; drafts and
  done notes never show (an `in_progress` note with no date stays in In progress). It ignores search, filters, the category strip and the sort control; the
  saved sort orders the Due today, In progress, Upcoming and To do, no date sections, while Overdue is always
  oldest due first. It follows the workspace scope. The Today tab and sidebar row show a red count pill (`99+` above 99, none at zero) of overdue + due today notes in the current workspace; it ignores the list's "all workspaces" switch. Opening a card keeps `?view=today` in the URL, so Back returns to it.
- **NoteCard:** a flat block: title (or first line), an expand arrow (desktop only; on the phone
  a tap opens the note), meta pills (draft, checklist progress, snooze, reminder, workspace, due
  date, red when overdue), status / done / snooze icon buttons, up to 2 tags then "+N", and tinted
  category labels (a full-width footer on the phone); deleted taxonomy is greyed. Expanded: body,
  link previews, audio, attachments, urgency, importance, a "link not read" chip per entry in
  `unreadLinks`, created and updated dates, all tags.
- **NoteRow:** the Compact form of a note, used by every list (flat list, Today, the open Done row)
  in one divided card: a 44px status mark (ring, ring with a dot, check; same label as the card's
  status button), a one-line title that opens the note, checklist `done/total`, due date (with a
  screen-reader "Overdue") and the first category (a tinted label with its name). A draft row shows a
  "draft" pill. Snooze is not on the row; the note page has a Snooze button that opens the same
  sheet.
- **Note page:** a heavy title. Desktop: rows for due date, status, categories, tags and
  workspace, with Edit in the nav bar. Phone: status pill, due date and workspace rows, labels after
  the body, and a fixed bottom bar with the updated date, snooze and edit.
- **NoteEditor** — one component with four callers: new draft review, edit, outbox item, import
  row. Body, `TaxonomyPicker` (existing chips, alphabetical (Hebrew-aware), Claude's new names with a "new" badge, inline
  create; below `sm` only suggested + selected categories show inline, the rest via a "more categories" bottom-sheet dialog), due date, importance, urgency, status select (any tracked status), link previews,
  audio player, Re-analyze, Submit/Save. In draft review a wide pane puts the suggestions beside
  the text. A new note is text first, with the recorder fixed at the bottom (phone) or as the pane
  footer (desktop).
- **Delete** → Undo toast (5 s) → `POST /notes/:id/restore`.
- **Chat:** recolor cards show a `.cat-pill` preview in the new color. In the detail pane from `lg`, full screen below it; streaming answers; action cards with
  Approve / Dismiss; the cards of one answer form an action group, with "Approve all (N)" sending
  one `POST /taxonomy/actions` for the taxonomy cards; note change cards (`kind: 'note'`) are applied
  through `PATCH /notes/:id`, one call per card, each succeeding or failing on its own.
- **Categories & tags:** on the phone an accordion with one category open; on desktop the list
  and the editor side by side.
- **Settings:** a grouped bottom sheet below 640px; a wide dialog from there, two columns from
  `lg`.
- **Sign-in:** a plain page with a line drawing and the azure Google button, centered.
- **Import:** paste into a textarea or pick a `.txt` file → analyze → review (new categories, new
  tags, notes — checkboxes; each note row opens the NoteEditor) → confirm. When some links were
  not read, a banner on the review screen says so ("Claude read 30 of 47 links. 17 notes have
  links that were not read. After import, filter 'Links not read' and press Re-analyze on each."),
  those rows show the chip, and the toast after confirm repeats the count with a "Show them"
  button that applies the filter.
- **Share target:** manifest `share_target` (POST multipart to `/share-target`: `title`/`text`/`url`
  + `files`). `public/share-sw.js` (imported by the Workbox worker) stashes the share in Cache
  Storage `share-inbox` (`/share-inbox/meta` JSON + `/share-inbox/file/<i>`, max 20 files, a new
  share replaces the old) and answers 303 → `/new`. `features/share/shareTarget.ts` reads the stash
  (Zod-parsed); a legacy GET launch (`/?text=…`) is written into the same stash. `NotesScreen`
  opens compose prefilled when a share is pending, also after sign-in; the stash is cleared on
  create, cancel and sign-out.
- All UI text from `locales/he.json` / `en.json`; Hebrew is default; `dir` follows the language.

## Offline

- `useOnline` (navigator events + a failed request) drives an `OfflineBanner`.
- While offline, add-note writes to the outbox: `localStorage` key `notes-outbox-v1`
  (`{clientId, body, createdAt, hasAudio}[]`, Zod-parsed on read, bad entries dropped with a
  console warning); audio blobs in IndexedDB via `idb-keyval`, keyed by `clientId`.
- Back online with a non-empty outbox → `OutboxDialog` lists the items; each opens in the
  NoteEditor; Confirm → `POST /notes` with its `clientId` (idempotent, safe to retry) → the
  returned draft continues in the normal review → the item leaves the outbox.
- **Delete waiting notes:** `OutboxList` (used by `OutboxDialog` and the offline `PendingOutbox`)
  has a trash button per note and "delete all" with 2+. Delete is a soft delete: the entry gets
  `deletedAt` (epoch ms) and `readOutbox()` hides it; an undo toast (5 s) clears the flag, keeping
  order, `createdAt` and the recording. `purgeOutbox()` (on app load and after each delete) really
  removes entries deleted over 60 s ago, with their recordings. If storage refuses, the note stays
  and an error toast shows. Works offline; disabled while a note is sending.
- **Slow server:** a new note (text or voice) waits up to 90 s (`GIVE_UP_MS`) for its answer
  (`withServerWatch` in `lib/api.ts`, used by the create hooks). Silence before that is normal: the
  server reads the note's links and asks the AI first (24 s seen), and a Render free instance that is
  asleep holds requests while it wakes (about 35 s measured, over 60 s seen on a phone). The save is
  queued (`ApiNetworkError`, so the outbox path takes it: same `clientId`, idempotent resend) only
  when its own request fails at the network level or the 90 s pass. There is no `/health` probe: one
  that failed by itself while the server was fine used to cancel healthy saves at 8 s. Any HTTP
  answer, to a query or a mutation (4xx/5xx included), ends the 30 s offline window early
  (`reportResult` in `useOnline.ts`, wired to `QueryCache` and `MutationCache`). Saves always try
  the server first and queue straight away only when `navigator.onLine` is false.
  While `navigator.onLine` but `useOnline()` is false the banner says the server isn't answering.
- **Self-healing sync:** when `useOnline()` turns true and the tab is focused, active queries in the
  error state are refetched (`useRefetchOnReconnect` in `App.tsx`) — at most every 30 s while the
  server is unreachable, no timer; a hidden tab waits for React Query's refetch-on-focus.
- **Token refresh offline:** `accessToken()` throws auth-js's retryable fetch error when the refresh
  can't reach Supabase; `lib/api.ts` maps it to `ApiNetworkError` (no request goes out without a
  token), so the banner shows and a new note is queued in the outbox.
- The app shell is precached by `vite-plugin-pwa`. The React Query cache for notes, taxonomy and
  settings is persisted to IndexedDB (`lib/queryPersist.ts`, 7 days), parsed against the shared
  schemas on restore, so the last-synced notes are readable offline after a cold start. The last good result is kept when a refresh fails. Sign-out
  (or any transition to signed out) clears it. Offline, queued notes show in a "ממתינים לשליחה (N)"
  section above the cached notes; editing stays disabled.
- A reload shows the cached notes without waiting for `/me`, using the last known access per user
  (`localStorage` `notes-last-access-v1`, `{userId, isAdmin}`, only `allowed` is stored, Zod-parsed,
  cleared on sign-out, user switch and revoke). `/me` is re-checked in the background; a 403 there
  wipes the cache. The record is used only while auth-js still has the session in `localStorage`
  (`storedUserId()`), so the notes open at once even when an expired token's refresh is slow or
  hangs. A `null` session from auth-js with the session still stored is a failed refresh (network,
  5xx), not a sign-out: keep the notes and the last access (allowed, not admin if unknown); auth-js
  retries and `TOKEN_REFRESHED` re-checks `/me`. Real sign-out and a rejected token remove the
  stored session first, so they wipe as before; an offline `signOut` removes it itself.
- **Sync pill** (`features/offline/SyncPill.tsx`, state in `syncStatus.ts`): a fixed pill at the
  top for the notes sync. `watchNotesSync` (wired in `App.tsx`) marks a fetch as *background* when
  cached data exists and no mutation is in flight (the first load and the user's own saves show
  nothing). Background sync ≥ 1 s → "מתעדכן…"; ≥ 8 s → slow text with the saved time
  (`dataUpdatedAt`); success with changes (`diffNotes`: new/changed `updatedAt`/removed) →
  "עודכן · N שינויים" for 2.5 s; success with 0 changes after the pill was visible → "הכל מעודכן"
  2.5 s; non-network failure after it was visible → "לא הצלחנו לעדכן" + retry, 6 s. Hidden while
  offline (the banner owns that). `noteStore` Meta keeps `syncedAt` (optional, `VERSION` stays 1);
  restored notes get `dataUpdatedAt = syncedAt`, still stale. Only the non-syncing states are in
  the `aria-live` region.
- **Fresh highlight** (`NoteList` → `NoteCard fresh`): notes in the last *background* sync's
  `changedIds` get a one-time `--color-accent-soft` → card background fade (1.2 s, `.note-fresh`;
  colour only, so reduced motion keeps it). `NoteList` clears the flag 1.5 s after the result's `at`.

## Android

- Manifest gets icons (192, 512, maskable) and `share_target`.
- Bubblewrap TWA: `apps/web/twa-manifest.json`, `apps/web/public/.well-known/assetlinks.json`
  (SHA-256 fingerprint from env), `scripts/build-android.sh` builds a signed AAB/APK when
  `ANDROID_KEYSTORE*` env is set and skips with a warning otherwise.
- Creating the keystore, installing on a phone and any Play Store step are human-only.

## Deploy

`scripts/deploy-hosted.sh`, adapted from the sibling repo: hosted Supabase migrations and the
Google provider, Render API service (env incl. `GOOGLE_GENERATIVE_AI_API_KEY`, `GROQ_API_KEY`,
`JINA_API_KEY` when set,
`ALLOWED_EMAILS`, `SUPABASE_URL`, `WEB_ORIGIN`), Cloudflare Pages for the web, cron-job.org
keep-alive (`/health` every 14 min 06:00–23:00; `/health?deep=1` daily) and a reminders job
(`POST /cron/reminders` every 5 min, header `x-cron-secret`; one send per note per slot via
`reminder_sends`). VAPID keys, `CRON_SECRET` go to Render, `VITE_VAPID_PUBLIC_KEY` to Pages. Idempotent; each step
skips with a warning when its key is missing.

Creating accounts and keys is human-only, in a `needs-human` setup issue with exact steps
(Supabase project, Google OAuth client, Supabase Google provider, Google AI Studio key, Groq key, Render + GitHub, Cloudflare Pages GitHub app + API token + account id,
cron-job.org key, optional Jina Reader key). `scripts/setup-hosted.sh` (built with the `wizard` skill) walks through those
steps: for each value it shows where to find it and asks for it; it creates `.env` from
`.env.example` when `.env` is missing and otherwise appends; it never overwrites a filled key; it
appends any missing key name to `.env.example` with an empty value; it is re-runnable; at the end
it offers to run `pnpm deploy:hosted`.

## Test plan

- **API** — `app.inject` via `buildServer({ db, ai: fakeAi, verifyToken: testVerifier, … })`,
  DB-backed suites under `describe.skipIf(!databaseUrl)`:
  auth 401 / 403 not_allowed; taxonomy CRUD, name conflicts, soft delete/restore, deleted not
  linkable but kept on notes; note create → draft + suggestion (fake), repeated `clientId`;
  submit creates new taxonomy in one transaction; transitions allowed and `422`; another user's
  ids → `404` / `422`; audio size and mime limits, playback; import analyze writes nothing,
  confirm all-or-nothing; link preview against a local HTTP fixture server, private-IP
  rejection; link context: a fixture page's title reaches the fake AI prompt, a failing link
  lands in `unreadLinks`, a 403 fixture is retried through a fake reader when `JINA_API_KEY` is
  set and stays unread without it, the 3-link cap per note, the 30-link cap per import; chat: `find_notes` scoped to the caller, `propose_change` never writes.
- **Pure units** — `note.ts` transitions and invariant, `taxonomy.ts` rules, `classify.ts`
  mapping (unknown ids, duplicate names), `noteQuery.ts` (every filter, the sort order, overdue
  on the today boundary), `links.ts` URL forms, `outbox.ts`.
- **Web (React Testing Library)** — NoteEditor (new badge, transitions), NoteFilters, ChatPanel
  with a scripted stream, ImportDialog checkboxes, OutboxDialog, language toggle flips `dir`.
- **E2E (Playwright, `AI_FAKE=1`, seeded user)** — sign in → add text note → review draft →
  submit → appears in sort order; filter by tag; offline → add note → online → dialog → send;
  chat "what categories do I have". Screenshots at 390 px and desktop, light and dark.
  The full suite runs in CI on every PR, on pushes to `main` and on manual runs.
- No real LLM or Groq call in any test or in CI.

## Milestones

Issues are numbered in work order; each lists its blockers under `## Blocked by`.

1. App shell: Tailwind 4, i18n (he/en, RTL/LTR), UI skills
2. Google sign-in with email allowlist — blocked by 1
3. Categories and tags API with soft delete — blocked by 2
4. Text note → Claude draft → submit — blocked by 3
5. Notes list: filters, urgency sort, saved sort — blocked by 4
6. Edit, status steps, soft delete with undo, re-analyze — blocked by 4
7. Voice notes — blocked by 4
8. Link previews, video playback, Claude reads links — blocked by 4
9. Chat agent: questions about notes — blocked by 5
10. Chat agent: taxonomy changes via action cards — blocked by 9, 3
11. Import old notes — blocked by 4, 8
12. Offline outbox — blocked by 4, 7
13. Share target and installable PWA — blocked by 4
14. Hosted deploy and setup wizard — blocked by 2
15. Android app (TWA) — blocked by 13, 14
16. E2E happy paths — blocked by 5, 6, 9, 12

Human-only: "Create hosted accounts, keys and OAuth client" (`needs-human`, not in the ralph
queue) — steps in Deploy.

import {
  type CategoryColor,
  type ActionsBody,
  ActionsResponse,
  AddUserBody,
  AllowedUser,
  AllowedUserList,
  ApiError,
  ATTACHMENT_MIMES,
  Attachment,
  ChatPart,
  type ChatRequest,
  AUDIO_MIMES,
  Category,
  HealthResponse,
  type ImportAnalyze,
  type Importance,
  type FilterFromTextBody,
  FilterFromTextResponse,
  type ImportConfirm,
  ImportCreated,
  ImportProposal,
  LinkPreview,
  Me,
  Note,
  NoteAnalyze,
  NoteChanges,
  NoteCreate,
  NoteCreated,
  NoteEdit,
  NoteList,
  type PushSubscriptionBody,
  PushTestResult,
  Settings,
  type SettingsPatch,
  Suggestion,
  Tag,
  Taxonomy,
  Workspace,
  type WorkspaceEdit,
  WorkspaceList,
} from '@notes/shared';
import { z } from 'zod';
import { isAuthRetryableFetchError } from '@supabase/auth-js';
import { accessToken } from './supabase';

// The single typed API client: every call to the API goes through here, and every response is
// parsed against its shared schema before the UI sees it.

const BaseUrl = z.url().default('http://localhost:3000');
const parsedBaseUrl = BaseUrl.safeParse(import.meta.env.VITE_API_URL);
if (!parsedBaseUrl.success) throw new Error('VITE_API_URL is not a valid URL');
const baseUrl = parsedBaseUrl.data;

/** A non-2xx answer; `code` is the API's `error` string when it sent one. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

/** The request got no HTTP answer (offline, DNS, CORS): the API is unreachable. */
export class ApiNetworkError extends Error {}

/** `accessToken()`, with a token refresh that can't reach Supabase typed as `ApiNetworkError`. */
async function authToken(): Promise<string | null> {
  try {
    return await accessToken();
  } catch (err) {
    if (isAuthRetryableFetchError(err)) throw new ApiNetworkError(err.message);
    throw err;
  }
}

/** `fetch`, with the `TypeError` it rejects with on a network failure typed as `ApiNetworkError`. */
async function send(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err instanceof TypeError) throw new ApiNetworkError(err.message);
    throw err;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function request<T>(
  method: Method,
  path: string,
  schema: z.ZodType<T>,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const token = path === '/health' ? null : await authToken();
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  // FormData sets its own multipart content-type (with the boundary).
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['content-type'] = 'application/json';
  const res = await send(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: isForm ? body : JSON.stringify(body) } : {}),
    ...(signal ? { signal } : {}),
  });
  const json: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const err = ApiError.safeParse(json);
    throw new ApiRequestError(
      res.status,
      err.success ? err.data.error : undefined,
      `${method} ${path} failed: ${res.status}`,
    );
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error(`${method} ${path}: unexpected response`);
  return parsed.data;
}

const NoContent = z.undefined();

/** `POST /notes` with a recording: the server transcribes it and drafts the note. */
function createVoiceNote(
  audio: Blob,
  meta: Omit<NoteCreate, 'body'>,
  signal?: AbortSignal,
): Promise<NoteCreated> {
  const form = new FormData();
  form.set('clientId', meta.clientId);
  form.set('today', meta.today);
  form.set('locale', meta.locale);
  if (meta.title) form.set('title', meta.title);
  if (meta.workspaceId) form.set('workspaceId', meta.workspaceId);
  form.set('audio', audio, 'voice');
  return request('POST', '/notes', NoteCreated, form, signal);
}

/** Bytes of an authenticated GET (an `<audio>`/`<img>` tag cannot send the bearer token). */
async function fetchBlob(path: string, mimes: readonly string[]): Promise<Blob> {
  const token = await authToken();
  const res = await send(`${baseUrl}${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok)
    throw new ApiRequestError(res.status, undefined, `GET ${path} failed: ${res.status}`);
  const blob = await res.blob();
  const mime = (blob.type.split(';')[0] ?? '').trim();
  if (!mimes.includes(mime)) {
    throw new ApiRequestError(res.status, undefined, `GET ${path}: unexpected type ${blob.type}`);
  }
  return blob;
}

/** The recording bytes of a note. */
function noteAudio(id: string): Promise<Blob> {
  return fetchBlob(`/notes/${encodeURIComponent(id)}/audio`, AUDIO_MIMES);
}

/** `POST /notes/:id/attachments`: one file per request. */
function uploadAttachment(noteId: string, file: File): Promise<Attachment> {
  const form = new FormData();
  form.set('file', file, file.name);
  return request('POST', `/notes/${encodeURIComponent(noteId)}/attachments`, Attachment, form);
}

/** The bytes of one attachment. */
function attachmentFile(noteId: string, id: string): Promise<Blob> {
  return fetchBlob(
    `/notes/${encodeURIComponent(noteId)}/attachments/${encodeURIComponent(id)}`,
    ATTACHMENT_MIMES,
  );
}

/**
 * `POST /chat`: reads the SSE stream and hands each recognised part to `onPart`.
 * Parts the panel does not use are skipped.
 */
async function chat(
  input: ChatRequest,
  onPart: (part: ChatPart) => void,
  signal?: AbortSignal,
): Promise<void> {
  const token = await authToken();
  const res = await send(`${baseUrl}/chat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(input),
    ...(signal ? { signal } : {}),
  });
  if (!res.ok || !res.body) {
    throw new ApiRequestError(res.status, undefined, `POST /chat failed: ${res.status}`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const event of events) {
      const data = event.startsWith('data: ') ? event.slice(6) : undefined;
      if (data === undefined) continue;
      let json: unknown;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      const part = ChatPart.safeParse(json);
      if (part.success) onPart(part.data);
    }
  }
}

/** No answer to a save after this long: probe `/health` to see whether the server is there. */
export const SLOW_SAVE_MS = 8000;
/** With a recent failure (`quick`), a probe that hangs this long counts as the server not answering. */
export const PROBE_MS = 3000;
/**
 * Hard cap from the start of a save. A Render free instance that is asleep holds requests for
 * 30-60 s while it wakes, so a silent probe is not proof of a dead server; no answer by now is.
 */
export const GIVE_UP_MS = 60_000;

/**
 * Runs a save, and if it has no answer after SLOW_SAVE_MS probes `/health`. It gives up (aborts
 * and rejects with `ApiNetworkError`, so the caller queues it) only on real evidence: the probe
 * got no HTTP answer at all (`ApiNetworkError`), or GIVE_UP_MS passed. A probe that answers (a slow
 * AI answer) or hangs (a server waking up) keeps the save waiting. With `quick` (a no-answer
 * failure happened lately) a probe that hangs past PROBE_MS also gives up: a sleeping server and
 * a network that hangs look the same, so the long wait is only for when nothing has failed lately.
 */
export function withServerWatch<T>(
  send: (signal: AbortSignal) => Promise<T>,
  { quick = false }: { quick?: boolean } = {},
): Promise<T> {
  const controller = new AbortController();
  let gaveUp = false;
  let settled = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const watchdog = new Promise<never>((_, reject) => {
    const giveUp = () => {
      if (settled || gaveUp) return;
      gaveUp = true;
      console.warn('create note: server not answering; queued');
      controller.abort();
      reject(new ApiNetworkError('server not answering'));
    };
    timers.push(
      setTimeout(() => {
        api.health(AbortSignal.timeout(quick ? PROBE_MS : GIVE_UP_MS)).catch((err: unknown) => {
          // Any HTTP answer means the server is there. A hang only counts when `quick`.
          if (err instanceof ApiNetworkError || (quick && !(err instanceof ApiRequestError))) {
            giveUp();
          }
        });
      }, SLOW_SAVE_MS),
      setTimeout(giveUp, GIVE_UP_MS),
    );
  });
  return Promise.race([
    send(controller.signal).catch((err: unknown) => {
      if (gaveUp) throw new ApiNetworkError('server not answering');
      throw err;
    }),
    watchdog,
  ]).finally(() => {
    settled = true;
    timers.forEach(clearTimeout);
  });
}

export const api = {
  chat,
  me: () => request('GET', '/me', Me),
  users: () => request('GET', '/users', AllowedUserList),
  addUser: (input: AddUserBody) => request('POST', '/users', AllowedUser, input),
  setUserAdmin: (email: string, isAdmin: boolean) =>
    request('PATCH', `/users/${encodeURIComponent(email)}`, AllowedUser, { isAdmin }),
  removeUser: (email: string) =>
    request('DELETE', `/users/${encodeURIComponent(email)}`, NoContent),
  noteChanges: (since?: string) => {
    const query = since ? `?${new URLSearchParams({ since })}` : '';
    return request('GET', `/notes/changes${query}`, NoteChanges);
  },
  health: (signal?: AbortSignal) => request('GET', '/health', HealthResponse, undefined, signal),
  settings: () => request('GET', '/settings', Settings),
  subscribePush: (sub: PushSubscriptionBody) =>
    request('POST', '/push/subscriptions', NoContent, sub),
  unsubscribePush: (endpoint: string) =>
    request('DELETE', '/push/subscriptions', NoContent, { endpoint }),
  sendPushTest: () => request('POST', '/push/test', PushTestResult, {}),
  saveSettings: (patch: SettingsPatch) => request('PUT', '/settings', Settings, patch),
  taxonomy: () => request('GET', '/taxonomy', Taxonomy),
  workspaces: () => request('GET', '/workspaces', WorkspaceList),
  createWorkspace: (name: string) => request('POST', '/workspaces', Workspace, { name }),
  editWorkspace: (id: string, edit: WorkspaceEdit) =>
    request('PATCH', `/workspaces/${id}`, Workspace, edit),
  deleteWorkspace: (id: string) => request('DELETE', `/workspaces/${id}`, NoContent),
  applyActions: (input: ActionsBody) =>
    request('POST', '/taxonomy/actions', ActionsResponse, input),
  createCategory: (name: string) => request('POST', '/categories', Category, { name }),
  renameCategory: (id: string, name: string) =>
    request('PATCH', `/categories/${id}`, Category, { name }),
  setCategoryColor: (id: string, color: CategoryColor) =>
    request('PUT', `/categories/${id}/color`, Category, { color }),
  setCategoryPinned: (id: string, pinned: boolean) =>
    request('PUT', `/categories/${id}/pinned`, Category, { pinned }),
  setCategoryImportance: (id: string, importance: Importance | null) =>
    request('PUT', `/categories/${id}/importance`, Category, { importance }),
  deleteCategory: (id: string) => request('DELETE', `/categories/${id}`, NoContent),
  restoreCategory: (id: string) => request('POST', `/categories/${id}/restore`, Category),
  createTag: (categoryId: string, name: string) =>
    request('POST', `/categories/${categoryId}/tags`, Tag, { name }),
  renameTag: (id: string, name: string) => request('PATCH', `/tags/${id}`, Tag, { name }),
  deleteTag: (id: string) => request('DELETE', `/tags/${id}`, NoContent),
  restoreTag: (id: string) => request('POST', `/tags/${id}/restore`, Tag),
  notes: () => request('GET', '/notes', NoteList),
  createNote: (input: NoteCreate, signal?: AbortSignal) =>
    request('POST', '/notes', NoteCreated, input, signal),
  createVoiceNote,
  noteAudio,
  uploadAttachment,
  attachmentFile,
  deleteAttachment: (noteId: string, id: string) =>
    request(
      'DELETE',
      `/notes/${encodeURIComponent(noteId)}/attachments/${encodeURIComponent(id)}`,
      NoContent,
    ),
  updateNote: (id: string, edit: NoteEdit) => request('PATCH', `/notes/${id}`, Note, edit),
  deleteNote: (id: string) => request('DELETE', `/notes/${id}`, NoContent),
  restoreNote: (id: string) => request('POST', `/notes/${id}/restore`, Note),
  linkPreview: (url: string, reader = false) =>
    request(
      'GET',
      `/links/preview?url=${encodeURIComponent(url)}${reader ? '&reader=1' : ''}`,
      LinkPreview,
    ),
  analyzeImport: (input: ImportAnalyze) =>
    request('POST', '/imports/analyze', ImportProposal, input),
  confirmImport: (input: ImportConfirm) =>
    request('POST', '/imports/confirm', ImportCreated, input),
  filterFromText: (input: FilterFromTextBody) =>
    request('POST', '/notes/filter-from-text', FilterFromTextResponse, input),
  analyzeNote: (id: string, input: NoteAnalyze) =>
    request('POST', `/notes/${id}/analyze`, Suggestion, input),
};

/** Generic verbs for features that add their own endpoints. */
export const http = {
  get: <T>(path: string, schema: z.ZodType<T>) => request('GET', path, schema),
  post: <T>(path: string, schema: z.ZodType<T>, body?: unknown) =>
    request('POST', path, schema, body),
  put: <T>(path: string, schema: z.ZodType<T>, body?: unknown) =>
    request('PUT', path, schema, body),
  patch: <T>(path: string, schema: z.ZodType<T>, body?: unknown) =>
    request('PATCH', path, schema, body),
  delete: <T>(path: string, schema: z.ZodType<T>) => request('DELETE', path, schema),
};

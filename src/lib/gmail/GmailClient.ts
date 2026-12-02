import { EmailInput } from '../parser/ChaseEmailParser';

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export interface GmailMessageRef {
  id: string;
  threadId: string;
}

export interface ListResult {
  messages: GmailMessageRef[];
  nextPageToken?: string;
  resultSizeEstimate: number;
}

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPart {
  mimeType?: string;
  headers?: GmailHeader[];
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

interface GmailMessage {
  id: string;
  internalDate?: string;
  payload?: GmailPart;
}

function base64UrlDecode(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

export class GmailAuthError extends Error {}

export class GmailClient {
  /** Acquire an OAuth token via the Chrome Identity API. */
  getToken(interactive: boolean): Promise<string> {
    return new Promise((resolve, reject) => {
      chrome.identity.getAuthToken({ interactive }, (token) => {
        if (chrome.runtime.lastError || !token) {
          reject(new GmailAuthError(chrome.runtime.lastError?.message ?? 'No OAuth token'));
          return;
        }
        resolve(token as string);
      });
    });
  }

  removeCachedToken(token: string): Promise<void> {
    return new Promise((resolve) => {
      chrome.identity.removeCachedAuthToken({ token }, () => resolve());
    });
  }

  async disconnect(): Promise<void> {
    try {
      const token = await this.getToken(false);
      await this.removeCachedToken(token);
      // Best-effort revoke so the next connect re-prompts cleanly.
      await fetch(`https://accounts.google.com/o/oauth2/revoke?token=${token}`).catch(() => {});
    } catch {
      // Already disconnected.
    }
  }

  private async request<T>(path: string, interactive = false): Promise<T> {
    let token = await this.getToken(interactive);
    let res = await fetch(`${GMAIL_BASE}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      // Token likely expired — drop it and retry once.
      await this.removeCachedToken(token);
      token = await this.getToken(interactive);
      res = await fetch(`${GMAIL_BASE}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      if (res.status === 401 || res.status === 403) {
        throw new GmailAuthError(`Gmail auth failed (${res.status})`);
      }
      throw new Error(`Gmail API ${res.status}: ${body.slice(0, 200)}`);
    }
    return (await res.json()) as T;
  }

  async getProfileEmail(interactive = false): Promise<string> {
    const profile = await this.request<{ emailAddress: string }>('/profile', interactive);
    return profile.emailAddress;
  }

  async listMessages(query: string, pageToken?: string): Promise<ListResult> {
    const params = new URLSearchParams({ q: query, maxResults: '100' });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await this.request<Partial<ListResult>>(`/messages?${params.toString()}`);
    return {
      messages: data.messages ?? [],
      nextPageToken: data.nextPageToken,
      resultSizeEstimate: data.resultSizeEstimate ?? 0,
    };
  }

  async getMessage(id: string): Promise<EmailInput> {
    const msg = await this.request<GmailMessage>(`/messages/${id}?format=full`);
    const headers = msg.payload?.headers ?? [];
    const header = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

    const { body, isHtml } = extractBody(msg.payload);
    return {
      from: header('From'),
      subject: header('Subject'),
      body,
      isHtml,
      internalDateMs: msg.internalDate ? Number(msg.internalDate) : Date.now(),
    };
  }
}

/** Walk the MIME tree, preferring text/html then text/plain. */
function extractBody(payload?: GmailPart): { body: string; isHtml: boolean } {
  if (!payload) return { body: '', isHtml: false };
  const html = findPart(payload, 'text/html');
  if (html?.body?.data) return { body: base64UrlDecode(html.body.data), isHtml: true };
  const plain = findPart(payload, 'text/plain');
  if (plain?.body?.data) return { body: base64UrlDecode(plain.body.data), isHtml: false };
  if (payload.body?.data) {
    return { body: base64UrlDecode(payload.body.data), isHtml: (payload.mimeType ?? '').includes('html') };
  }
  return { body: '', isHtml: false };
}

function findPart(part: GmailPart, mimeType: string): GmailPart | null {
  if (part.mimeType === mimeType && part.body?.data) return part;
  for (const child of part.parts ?? []) {
    const found = findPart(child, mimeType);
    if (found) return found;
  }
  return null;
}

import { SessionIdSchema } from './schemas';

const SESSION_STORAGE_KEY = 'raahat_session_id';
const SESSION_COOKIE_NAME = 'raahat_session_id';

export function getOrCreateClientSessionId(): string {
  if (typeof window === 'undefined') {
    throw new Error('getOrCreateClientSessionId must be called in browser');
  }

  const stored = window.localStorage.getItem(SESSION_STORAGE_KEY);
  const parsed = SessionIdSchema.safeParse(stored);
  if (parsed.success) {
    setSessionCookie(parsed.data);
    return parsed.data;
  }

  const fresh = crypto.randomUUID();
  window.localStorage.setItem(SESSION_STORAGE_KEY, fresh);
  setSessionCookie(fresh);
  return fresh;
}

function setSessionCookie(sessionId: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${SESSION_COOKIE_NAME}=${sessionId}; path=/; max-age=2592000; SameSite=Lax`;
}

export function validateSessionId(value: unknown): string | null {
  const parsed = SessionIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

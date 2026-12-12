import { createWebGateway, createWebSession } from 'sharedLogic';

const env = import.meta.env;

// People sign in directly against the Management API (no external identity provider, no redirects).
// Tokens live in this tab's sessionStorage (WebSessionStorage): F5 keeps the session; 30 min without activity ends it (lib/idle.ts).
export const session = createWebSession(env.VITE_STUVVION_API_BASE_URL, env.VITE_STUVVION_ENVIRONMENT);
export const gateway = createWebGateway(session);

let started = false; // avoids a double start under React StrictMode
export function startSession() {
  if (started) return;
  started = true;
  session.start();
}

/** Wraps a facade call that reports `null` on success or a user-facing message. Rejects with that message. */
export function publicCall(run: (done: (error: string | null | undefined) => void) => void): Promise<void> {
  return new Promise((resolve, reject) => run((error) => (error ? reject(new Error(error)) : resolve())));
}

type Snap = { status: string; message?: string | null };

/**
 * One sign-in form for everyone: the server decides what kind of account it is. We try the platform realm first and,
 * only if the credentials are not accepted there, the customer realm. Wrong credentials produce the same generic message
 * either way (no account-type disclosure), and the snapshot status drives the redirect (console or portal).
 */
export function signInAny(email: string, password: string) {
  let stopped = false;
  let phase: 'ADMIN' | 'CUSTOMER' = 'ADMIN';
  let seenBusy = false;
  const stop = session.observe((s: Snap) => {
    if (stopped) return;
    if (s.status === 'SIGNING_IN') { seenBusy = true; return; }
    if (s.status === 'SIGNED_IN' || s.status === 'MFA_REQUIRED') { stopped = true; stop(); return; }
    if (seenBusy && phase === 'ADMIN') { // platform realm rejected the credentials: try customers
      phase = 'CUSTOMER'; seenBusy = false;
      session.signIn('CUSTOMER', email, password);
      return;
    }
    if (seenBusy) { stopped = true; stop(); }
  });
  session.signIn('ADMIN', email, password);
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { auth } from '../../lib/supabase';
import { DevSignIn } from './DevSignIn';
import { Notice } from '../../ui/Notice';

export function SignIn() {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setFailed(false);
    try {
      const { data, error } = await auth().signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin, skipBrowserRedirect: true },
      });
      if (error || !data.url) {
        setFailed(true);
        return;
      }
      window.location.replace(data.url);
    } catch {
      setFailed(true);
    }
  }

  return (
    <section className="enter-rise mx-auto mt-10 flex max-w-sm flex-col items-center gap-6 text-center">
      {/* Our own line drawing: a note sheet, Claude's marker on one line, and a pencil. */}
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 240 160"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-accent-ink h-32 w-60"
      >
        <path className="fill-marker stroke-none" d="M76 70h66l-3 14H74z" />
        <path d="M62 16h82l28 28v94a8 8 0 0 1-8 8H62a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8Z" />
        <path d="M144 16v20a8 8 0 0 0 8 8h20M76 52h50M76 98h70M76 116h44" />
        <path d="m160 130 6-22 38-38a8 8 0 0 1 11 0l5 5a8 8 0 0 1 0 11l-38 38Zm36-52 16 16" />
        <path d="M22 146h196M30 62v14m-7-7h14M204 24v10m-5-5h10" />
      </svg>
      <div className="flex flex-col gap-2">
        <h2 className="text-[1.75rem] leading-tight font-bold tracking-tight">
          {t('auth.welcome.title')}
        </h2>
        <p className="text-muted">{t('auth.welcome.body')}</p>
      </div>
      <div className="flex w-full flex-col gap-2">
        <button type="button" onClick={() => void signIn()} className="btn btn-primary w-full">
          {/* Google's mark keeps its own colors, so it sits on white inside the azure button. */}
          <span className="bg-google-surface grid size-6 place-items-center rounded-full">
            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
              <path
                fill="#EA4335"
                d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z"
              />
              <path
                fill="#FBBC05"
                d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.2z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z"
              />
            </svg>
          </span>
          {t('auth.signInGoogle')}
        </button>
        {failed ? <Notice tone="danger">{t('auth.signInError')}</Notice> : null}
        {import.meta.env.DEV ? <DevSignIn /> : null}
      </div>
    </section>
  );
}

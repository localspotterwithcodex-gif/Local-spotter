"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ShoppingBag, Store } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useLocale } from "@/i18n/LocaleContext";
import { ApiError } from "@/lib/api/client";
import type { User, UserRole } from "@/types/user";

// Public identifiers (not secrets). The buttons only render when they are configured.
const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
const FACEBOOK_APP_ID = (process.env.NEXT_PUBLIC_FACEBOOK_APP_ID ?? "").trim();
const FACEBOOK_SDK_VERSION = "v19.0";

type Provider = "google" | "facebook";

interface GoogleId {
  initialize: (cfg: { client_id: string; callback: (r: { credential?: string }) => void }) => void;
  renderButton: (el: HTMLElement, opts: Record<string, string | number>) => void;
}
interface FacebookSdk {
  init: (cfg: { appId: string; cookie: boolean; xfbml: boolean; version: string }) => void;
  login: (cb: (r: { authResponse?: { accessToken?: string } | null }) => void, opts: { scope: string }) => void;
}
type SdkWindow = Window & { google?: { accounts: { id: GoogleId } }; FB?: FacebookSdk };

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "1") return resolve();
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("script")));
      return;
    }
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => {
      el.dataset.loaded = "1";
      resolve();
    };
    el.onerror = () => reject(new Error("script"));
    document.head.appendChild(el);
  });
}

interface Props {
  /** Called after a successful sign-in; the page decides where to go next. */
  onSuccess: (user: User) => void;
  onError: (message: string) => void;
}

/**
 * "Continue with Google" / "Continue with Facebook". The browser obtains a token from the
 * provider, the backend verifies it with the provider and issues the normal
 * HttpOnly session cookie. A brand-new account asks once which kind it is.
 */
export const SocialButtons: React.FC<Props> = ({ onSuccess, onError }) => {
  const { socialLogin } = useAuth();
  const { t, locale } = useLocale();
  const googleRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<{ provider: Provider; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [fbReady, setFbReady] = useState(false);

  const providerName = (p: Provider) => t(p === "google" ? "manage.social.google" : "manage.social.facebook");

  const attempt = useCallback(
    async (provider: Provider, token: string, role?: UserRole) => {
      setBusy(true);
      try {
        const user = await socialLogin(provider, token, role);
        setPending(null);
        onSuccess(user);
      } catch (err) {
        const body = err instanceof ApiError ? (err.body as { code?: string } | null) : null;
        if (err instanceof ApiError && err.status === 409 && body?.code === "ROLE_REQUIRED") {
          setPending({ provider, token });
        } else if (err instanceof ApiError && err.status === 503) {
          setPending(null);
          onError(t("manage.social.unavailable", { provider: providerName(provider) }));
        } else if (err instanceof ApiError && err.status === 400) {
          setPending(null);
          onError(t("manage.social.noEmail", { provider: providerName(provider) }));
        } else {
          setPending(null);
          onError(t("manage.social.failed", { provider: providerName(provider) }));
        }
      } finally {
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [socialLogin, onSuccess, onError, t]
  );
  const attemptRef = useRef(attempt);
  useEffect(() => {
    attemptRef.current = attempt;
  });

  // Google renders its own (policy-compliant) button.
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    loadScript("https://accounts.google.com/gsi/client")
      .then(() => {
        const id = (window as SdkWindow).google?.accounts.id;
        if (cancelled || !id || !googleRef.current) return;
        id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (r) => {
            if (r.credential) void attemptRef.current("google", r.credential);
          },
        });
        id.renderButton(googleRef.current, { type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with", width: 200, locale });
      })
      .catch(() => onError(t("manage.social.unavailable", { provider: providerName("google") })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Facebook: the SDK must be loaded before the click, because FB.login has to open its popup inside the click.
  useEffect(() => {
    if (!FACEBOOK_APP_ID) return;
    let cancelled = false;
    loadScript(`https://connect.facebook.net/${locale === "nl" ? "nl_NL" : "en_US"}/sdk.js`)
      .then(() => {
        const fb = (window as SdkWindow).FB;
        if (cancelled || !fb) return;
        fb.init({ appId: FACEBOOK_APP_ID, cookie: false, xfbml: false, version: FACEBOOK_SDK_VERSION });
        setFbReady(true);
      })
      .catch(() => onError(t("manage.social.unavailable", { provider: providerName("facebook") })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loginWithFacebook = () => {
    const fb = (window as SdkWindow).FB;
    if (!fb) return;
    fb.login(
      (r) => {
        const token = r.authResponse?.accessToken;
        if (token) void attemptRef.current("facebook", token); // no token = the user closed the popup
      },
      { scope: "public_profile,email" }
    );
  };

  if (!GOOGLE_CLIENT_ID && !FACEBOOK_APP_ID) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-[11px] text-ls-muted">
        <span className="flex-1 h-px bg-[#EAEAEA]" />
        {t("manage.social.or")}
        <span className="flex-1 h-px bg-[#EAEAEA]" />
      </div>
      <div className="flex flex-col items-center gap-3">
        {GOOGLE_CLIENT_ID && <div ref={googleRef} className="min-h-10" aria-label={t("manage.social.google")} />}
        {FACEBOOK_APP_ID && (
          <button
            type="button"
            onClick={loginWithFacebook}
            disabled={!fbReady || busy}
            className="h-10 w-[200px] rounded-full bg-[#1877F2] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#166FE5] focus:outline-none focus-visible:ring-2 focus-visible:ring-ls-navy focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true" fill="currentColor">
              <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.95.93-1.95 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
            </svg>
            {t("manage.social.continueFacebook")}
          </button>
        )}
      </div>

      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={t("manage.social.chooseRole")}>
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-xl text-center space-y-4">
            <h2 className="text-lg font-bold font-rubik text-ls-navy">{t("manage.social.chooseRole")}</h2>
            <p className="text-xs text-ls-muted">{t("manage.social.roleHint")}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void attempt(pending.provider, pending.token, "CONSUMER")}
              className="w-full p-4 rounded-2xl border-2 border-ls-pink-light bg-ls-bg hover:bg-ls-pink-light hover:border-ls-pink flex items-center gap-3 text-left text-sm font-bold text-ls-navy disabled:opacity-50"
            >
              <span className="w-10 h-10 rounded-xl bg-ls-pink text-ls-navy flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </span>
              {t("manage.social.consumer")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void attempt(pending.provider, pending.token, "BUSINESS_OWNER")}
              className="w-full p-4 rounded-2xl border-2 border-ls-navy/20 bg-ls-bg hover:bg-ls-navy/10 hover:border-ls-navy flex items-center gap-3 text-left text-sm font-bold text-ls-navy disabled:opacity-50"
            >
              <span className="w-10 h-10 rounded-xl bg-ls-navy text-white flex items-center justify-center">
                <Store className="w-5 h-5" />
              </span>
              {t("manage.social.owner")}
            </button>
            <button type="button" onClick={() => setPending(null)} className="text-xs font-bold text-ls-muted hover:underline">
              {t("manage.social.cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

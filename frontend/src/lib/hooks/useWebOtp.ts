"use client";

import { useEffect, useRef } from "react";

/**
 * Android Chrome (WebOTP API): while `active`, waits for an SMS whose last line is "@<this host> #<code>" (the backend
 * adds it), asks the user once, then passes the 6-digit code to `onCode`. Elsewhere it does nothing: iOS/macOS
 * Safari offers the same SMS above the keyboard through autoComplete="one-time-code" on the input.
 */
export function useWebOtp(active: boolean, onCode: (code: string) => void) {
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  });

  useEffect(() => {
    if (!active || typeof window === "undefined" || !("OTPCredential" in window)) return;
    const abort = new AbortController();
    navigator.credentials
      .get({ otp: { transport: ["sms"] }, signal: abort.signal } as CredentialRequestOptions)
      .then((cred) => {
        const code = (cred as (Credential & { code?: string }) | null)?.code;
        if (code && /^\d{6}$/.test(code)) onCodeRef.current(code);
      })
      .catch(() => {}); // aborted, dismissed, or timed out: the user types the code
    return () => abort.abort();
  }, [active]);
}

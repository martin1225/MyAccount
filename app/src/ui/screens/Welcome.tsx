import { useState } from "react";
import { useApp } from "../../state/app";
import { ILogo } from "../icons";
import { googleReady } from "../../config";
import type { Lang } from "../../domain/types";
import { Spinner } from "../components";
import { cls } from "../../lib/util";

export const LANGS: { v: Lang; label: string }[] = [
  { v: "en", label: "English" },
  { v: "ms", label: "Bahasa Melayu" },
  { v: "zh", label: "中文" },
];

export function LangPicker() {
  const { lang, setLang, t } = useApp();
  return (
    <div className="langs" role="radiogroup" aria-label={t("chooseLanguage")}>
      {LANGS.map((l) => (
        <button key={l.v} role="radio" aria-checked={lang === l.v} className={cls(lang === l.v && "on")} onClick={() => setLang(l.v)} style={l.v === "ms" ? { fontSize: 14 } : undefined}>
          {l.label}
        </button>
      ))}
    </div>
  );
}

const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;

export function Welcome() {
  const { t, startGoogle, startDemo, showToast } = useApp();
  const [busy, setBusy] = useState("");
  const google = async () => {
    setBusy(t("signingIn"));
    try {
      await startGoogle();
    } catch {
      showToast(t("signInFailed"));
    } finally {
      setBusy("");
    }
  };
  if (busy) return <div className="page plain"><Spinner text={busy} /></div>;
  return (
    <div className="page plain">
      <div className="hero">
        <div className="logo"><ILogo size={48} /></div>
        <h1>{t("welcomeTitle")}</h1>
        <p className="muted" style={{ fontSize: 17 }}>{t("welcomeBody")}</p>
      </div>
      <div className="section">{t("chooseLanguage")}</div>
      <LangPicker />
      {googleReady() ? (
        <button className="btn" onClick={google}>
          <GoogleG /> {t("continueGoogle")}
        </button>
      ) : (
        <div className="info" style={{ marginBottom: 12 }}>{t("googleNotReady")}</div>
      )}
      <p className="muted small center" style={{ margin: "10px 8px 18px" }}>{t("booksStayInDrive")}</p>
      <button className="btn secondary" onClick={() => startDemo()}>{t("tryDemo")}</button>
      <p className="muted small center" style={{ margin: "8px" }}>{t("tryDemoNote")}</p>
      {isIos && !standalone && <div className="soft" style={{ marginTop: 20 }}>{t("addToHome")}</div>}
    </div>
  );
}

export function GoogleG() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true" style={{ background: "#fff", borderRadius: 11, padding: 2 }}>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.7-2.9-.7-4.6s.3-3.2.7-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

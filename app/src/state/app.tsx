import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { del, get, set } from "idb-keyval";
import type { Batch, Books, Company, Lang, Role, Settings } from "../domain/types";
import { makeT, type T } from "../lib/i18n";
import { LocalStore } from "../data/localStore";
import { GoogleStore, findOwnerBooks, findStaffInbox, saveSession, type GoogleSession } from "../data/googleStore";
import { mergeBatch, upsertInBooks, type ListField, type Store } from "../data/store";
import { demoBooks } from "../data/demo";
import { NeedsSignIn, savedProfile, signIn, signOut, reconnect as gReconnect, preloadGoogle, type Profile } from "../platform/google";
import { parseJoin, restoreOwnerSession, type JoinParams } from "../data/googleSetup";
import { googleReady } from "../config";

export type Tab = "home" | "money" | "sales" | "reports" | "more";
export interface Route {
  name: string;
  params?: Record<string, unknown>;
}

type Phase = "loading" | "welcome" | "setup" | "join" | "locked" | "ready";

interface Prefs {
  lang: Lang;
  advanced: boolean;
  pinHash: string;
  checklistDismissed: boolean;
}

const defaultPrefs = (): Prefs => ({ lang: guessLang(), advanced: false, pinHash: "", checklistDismissed: false });

function guessLang(): Lang {
  const l = (navigator.language || "en").toLowerCase();
  if (l.startsWith("zh")) return "zh";
  if (l.startsWith("ms") || l.startsWith("id")) return "ms";
  return "en";
}

export interface AppState {
  phase: Phase;
  t: T;
  lang: Lang;
  setLang(l: Lang): void;
  prefs: Prefs;
  setPrefs(p: Partial<Prefs>): void;
  store: Store | null;
  books: Books | null;
  profile: Profile | null;
  role: Role;
  isDemo: boolean;
  join: JoinParams | null;
  tab: Tab;
  setTab(t: Tab): void;
  stack: Route[];
  go(name: string, params?: Record<string, unknown>): void;
  back(): void;
  reset(): void;
  toast: string;
  showToast(msg: string): void;
  needsReconnect: boolean;
  offline: boolean;
  pendingOutbox: number;
  syncing: boolean;
  lastLock: { locked: number; rejected: number } | null;
  needsPick: string[];
  startDemo(): Promise<void>;
  startGoogle(): Promise<void>;
  finishSetup(store: Store, books: Books): Promise<void>;
  finishJoin(session: GoogleSession): Promise<void>;
  setPhase(p: Phase): void;
  save(batch: Batch, attachment?: { blob: Blob; name: string }): Promise<string[]>;
  upsert(field: ListField, row: object): Promise<void>;
  saveCompany(c: Company): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  refresh(force?: boolean): Promise<void>;
  reconnect(): Promise<void>;
  logout(): Promise<void>;
  unlock(): void;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("no app");
  return v;
}

const OUTBOX = "outbox";

export async function hashPin(pin: string): Promise<string> {
  const salt = "myaccount-pin-v1";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + pin));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [prefs, setPrefsState] = useState<Prefs>(() => {
    try {
      return { ...defaultPrefs(), ...JSON.parse(localStorage.getItem("prefs") || "{}") };
    } catch {
      return defaultPrefs();
    }
  });
  const [store, setStore] = useState<Store | null>(null);
  const [books, setBooks] = useState<Books | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [join, setJoin] = useState<JoinParams | null>(null);
  const [tab, setTabState] = useState<Tab>("home");
  const [stack, setStack] = useState<Route[]>([]);
  const [toast, setToast] = useState("");
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [outbox, setOutbox] = useState<Batch[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastLock, setLastLock] = useState<{ locked: number; rejected: number } | null>(null);
  const [needsPick, setNeedsPick] = useState<string[]>([]);
  const storeRef = useRef<Store | null>(null);
  storeRef.current = store;

  const lang = prefs.lang;
  const t = useMemo(() => makeT(lang), [lang]);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((old) => {
      const next = { ...old, ...p };
      localStorage.setItem("prefs", JSON.stringify(next));
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
  }, [lang]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((m) => (m === msg ? "" : m)), 3500);
  }, []);

  const withOutbox = useCallback((b: Books | null, box: Batch[]): Books | null => (b ? box.reduce<Books>((acc, x) => mergeBatch(acc, x), b) : b), []);

  const handleError = useCallback(
    (e: unknown) => {
      if (e instanceof NeedsSignIn) setNeedsReconnect(true);
      else if (!navigator.onLine) setOffline(true);
      else showToast(t("errorGeneric"));
    },
    [showToast, t],
  );

  const flushOutbox = useCallback(async () => {
    const s = storeRef.current;
    if (!s) return;
    const box = ((await get(OUTBOX)) as Batch[] | undefined) || [];
    if (!box.length) return;
    const left: Batch[] = [];
    for (const b of box) {
      try {
        await s.append(b);
      } catch (e) {
        left.push(b);
        if (e instanceof NeedsSignIn) setNeedsReconnect(true);
      }
    }
    await set(OUTBOX, left);
    setOutbox(left);
  }, []);

  const refresh = useCallback(
    async (force = false) => {
      const s = storeRef.current;
      if (!s || s.mode === "demo") return;
      setSyncing(true);
      try {
        await flushOutbox();
        const r = await s.refresh(force);
        const box = ((await get(OUTBOX)) as Batch[] | undefined) || [];
        setBooks(withOutbox(r.books, box));
        if (r.locked || r.rejected) setLastLock({ locked: r.locked || 0, rejected: r.rejected || 0 });
        setNeedsPick(r.needsPick || []);
        setNeedsReconnect(false);
        setOffline(false);
      } catch (e) {
        handleError(e);
      } finally {
        setSyncing(false);
      }
    },
    [flushOutbox, handleError, withOutbox],
  );

  const enterReady = useCallback(
    async (s: Store, b: Books | null) => {
      setStore(s);
      storeRef.current = s;
      const box = ((await get(OUTBOX)) as Batch[] | undefined) || [];
      setOutbox(box);
      setBooks(withOutbox(b, box));
      setPhase(prefs.pinHash ? "locked" : "ready");
    },
    [prefs.pinHash, withOutbox],
  );

  // Start-up: join link, demo, or Google session.
  useEffect(() => {
    (async () => {
      const j = parseJoin(location.hash);
      if (j) {
        setJoin(j);
        history.replaceState(null, "", location.pathname);
      }
      preloadGoogle();
      const mode = localStorage.getItem("mode");
      if (!j && mode === "demo") {
        const s = new LocalStore("demo-owner");
        const b = await s.load();
        if (b) return enterReady(s, b);
      }
      const session = (await get("session")) as GoogleSession | undefined;
      if (!j && mode === "google" && session) {
        const p = await savedProfile();
        setProfile(p);
        const s = new GoogleStore(session);
        const b = await s.load();
        await enterReady(s, b);
        return;
      }
      setPhase(j ? "join" : "welcome");
    })().catch(() => setPhase("welcome"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Background sync: on open, every 60 s while visible, and when back online.
  useEffect(() => {
    if (phase !== "ready" || !store || store.mode === "demo") return;
    refresh();
    const id = window.setInterval(() => document.visibilityState === "visible" && refresh(), 60_000);
    const onVis = () => document.visibilityState === "visible" && refresh();
    const onOnline = () => {
      setOffline(false);
      refresh();
    };
    const onOffline = () => setOffline(true);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [phase, store, refresh]);

  const startDemo = useCallback(async () => {
    const s = new LocalStore("demo-owner");
    const b = demoBooks("demo-owner", lang);
    await s.init(b);
    localStorage.setItem("mode", "demo");
    setProfile({ sub: "demo", email: "", name: "Aisyah" });
    await enterReady(s, b);
  }, [enterReady, lang]);

  /** Continue with Google: sign in, then find existing books or start setup. */
  const startGoogle = useCallback(async () => {
    if (!googleReady()) return;
    const p = await signIn();
    setProfile(p);
    const existing = await findOwnerBooks().catch(() => null);
    if (existing) {
      const session = await restoreOwnerSession(p, existing);
      if (session) {
        await saveSession(session);
        localStorage.setItem("mode", "google");
        const s = new GoogleStore(session);
        await s.refresh(true);
        await enterReady(s, await s.load());
        return;
      }
    }
    const inbox = await findStaffInbox(p.email).catch(() => null);
    if (inbox) {
      // A staff member on a new phone: ask them to open their invite link again (we need the Lists file too).
      setPhase("join");
      return;
    }
    setPhase("setup");
  }, [enterReady]);

  const finishSetup = useCallback(
    async (s: Store, b: Books) => {
      localStorage.setItem("mode", s.mode);
      await enterReady(s, b);
    },
    [enterReady],
  );

  const finishJoin = useCallback(
    async (session: GoogleSession) => {
      await saveSession(session);
      localStorage.setItem("mode", "google");
      const s = new GoogleStore(session);
      await s.refresh(true);
      setJoin(null);
      await enterReady(s, await s.load());
    },
    [enterReady],
  );

  const save = useCallback(
    async (batch: Batch, attachment?: { blob: Blob; name: string }): Promise<string[]> => {
      const s = storeRef.current!;
      const ids: string[] = [];
      if (attachment) {
        try {
          ids.push(await s.upload(attachment.blob, attachment.name));
          for (const j of batch.journals) j.attachment_ids = [j.attachment_ids, ...ids].filter(Boolean).join(",");
        } catch (e) {
          if (e instanceof NeedsSignIn) setNeedsReconnect(true);
        }
      }
      try {
        await s.append(batch);
        setBooks((b) => (b ? mergeBatch(b, batch) : b));
      } catch (e) {
        // Keep it on the phone and send later (offline outbox).
        const box = [...(((await get(OUTBOX)) as Batch[] | undefined) || []), batch];
        await set(OUTBOX, box);
        setOutbox(box);
        setBooks((b) => (b ? mergeBatch(b, batch) : b));
        handleError(e);
      }
      return ids;
    },
    [handleError],
  );

  const upsert = useCallback(
    async (field: ListField, row: object) => {
      const s = storeRef.current!;
      await s.upsert(field, row);
      setBooks((b) => (b ? upsertInBooks(b, field, row) : b));
    },
    [],
  );

  const saveCompany = useCallback(async (c: Company) => {
    await storeRef.current!.saveCompany(c);
    setBooks((b) => (b ? { ...b, company: c } : b));
  }, []);

  const saveSettings = useCallback(async (st: Settings) => {
    await storeRef.current!.saveSettings(st);
    setBooks((b) => (b ? { ...b, settings: st } : b));
  }, []);

  const reconnect = useCallback(async () => {
    try {
      await gReconnect();
      setNeedsReconnect(false);
      await refresh();
    } catch {
      showToast(t("signInFailed"));
    }
  }, [refresh, showToast, t]);

  const logout = useCallback(async () => {
    if (storeRef.current?.mode === "google") await signOut().catch(() => undefined);
    if (storeRef.current?.mode === "demo") await LocalStore.wipe();
    await del("session");
    await del(OUTBOX);
    // Remove cached copies of the books from this phone.
    const keys = (await import("idb-keyval")).keys;
    for (const k of await keys()) if (String(k).startsWith("g:file:")) await del(k);
    localStorage.removeItem("mode");
    setPrefs({ pinHash: "", checklistDismissed: false });
    setStore(null);
    setBooks(null);
    setProfile(null);
    setStack([]);
    setTabState("home");
    setPhase("welcome");
  }, [setPrefs]);

  const go = useCallback((name: string, params?: Record<string, unknown>) => {
    setStack((s) => [...s, { name, params }]);
    window.scrollTo(0, 0);
  }, []);
  const back = useCallback(() => {
    if (history.state && history.state.d) history.back();
    else setStack((s) => s.slice(0, -1));
  }, []);
  const resetNav = useCallback(() => setStack([]), []);
  const setTab = useCallback((x: Tab) => {
    setStack([]);
    setTabState(x);
    window.scrollTo(0, 0);
  }, []);

  // Phone back button / swipe closes the top screen.
  useEffect(() => {
    const onPop = () => setStack((s) => (s.length ? s.slice(0, -1) : s));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const prevLen = useRef(0);
  useEffect(() => {
    if (stack.length > prevLen.current) history.pushState({ d: stack.length }, "");
    prevLen.current = stack.length;
  }, [stack.length]);

  const value: AppState = {
    phase,
    t,
    lang,
    setLang: (l) => setPrefs({ lang: l }),
    prefs,
    setPrefs,
    store,
    books,
    profile,
    role: store?.role || "owner",
    isDemo: store?.mode === "demo",
    join,
    tab,
    setTab,
    stack,
    go,
    back,
    reset: resetNav,
    toast,
    showToast,
    needsReconnect,
    offline,
    pendingOutbox: outbox.length,
    syncing,
    lastLock,
    needsPick,
    startDemo,
    startGoogle,
    finishSetup,
    finishJoin,
    setPhase,
    save,
    upsert,
    saveCompany,
    saveSettings,
    refresh,
    reconnect,
    logout,
    unlock: () => setPhase("ready"),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

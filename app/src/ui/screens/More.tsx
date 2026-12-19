import { useEffect, useState } from "react";
import { useApp } from "../../state/app";
import { Field, MoneyInput, Screen, Seg, Toggle } from "../components";
import { accName } from "../helpers";
import { LANGS } from "./Welcome";
import { PinSetup } from "./Pin";
import { ContactList } from "./Sales";
import { nextFreeCode } from "../../domain/coa";
import type { Account, AccountClass, Company, Role, Settings, User } from "../../domain/types";
import { GoogleStore } from "../../data/googleStore";
import { inviteLink, inviteUser, removeUser } from "../../data/googleSetup";
import { defaultPrivate, type PrivateSettings } from "../../data/store";
import { shareText } from "../../platform/pdf";
import { nowISO } from "../../lib/util";

function Row({ label, sub, onClick, danger }: { label: string; sub?: string; onClick: () => void; danger?: boolean }) {
  return (
    <button className="row" onClick={onClick}>
      <div className="grow"><div className={`title ${danger ? "danger" : ""}`}>{label}</div>{sub && <div className="meta">{sub}</div>}</div>
      <span className="chev">›</span>
    </button>
  );
}

export function More() {
  const { t, books, store, role, go, prefs, setPrefs, isDemo, logout, profile, lang } = useApp();
  if (!books || !store) return null;
  const owner = role === "owner";
  const url = store.sheetUrl();
  return (
    <div className="page">
      <div className="top"><h1>{t("moreTitle")}</h1></div>
      <div className="card row" style={{ gap: 12 }}>
        <div className="avatar">{(books.company.name || "M").slice(0, 1).toUpperCase()}</div>
        <div className="grow">
          <div className="title">{books.company.name}</div>
          <div className="meta">{isDemo ? t("demoMode") : `${profile?.email || ""} · ${t(`role_${role}`)}`}</div>
        </div>
      </div>
      {isDemo && <div className="soft" style={{ marginBottom: 12 }}>{t("demoExplain")}</div>}

      <div className="section">{t("business")}</div>
      <div className="list">
        {owner && <Row label={t("businessDetails")} onClick={() => go("business")} />}
        {owner && <Row label={t("staffAccess")} sub={t("peopleCount", { n: books.users.filter((u) => u.status === "active").length })} onClick={() => go("staff")} />}
        {role !== "staff" && <Row label={t("suppliers")} onClick={() => go("suppliers")} />}
        {owner && <Row label={t("categories")} onClick={() => go("categories")} />}
        {owner && <Row label={t("docSettings")} onClick={() => go("docsettings")} />}
        {owner && <Row label={t("taxSettings")} sub={books.company.sst_registered ? t("sstOn") : t("sstOff")} onClick={() => go("tax")} />}
        {owner && <Row label={t("smartScan")} onClick={() => go("scanning")} />}
      </div>

      <div className="section">{t("app")}</div>
      <div className="list">
        <div className="row"><div className="grow title">{t("language")}</div>
          <select className="input" style={{ width: "auto" }} value={lang} onChange={(e) => setPrefs({ lang: e.target.value as typeof lang })} aria-label={t("language")}>
            {LANGS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}
          </select>
        </div>
        <Row label={t("pinLock")} sub={prefs.pinHash ? t("on") : t("off")} onClick={() => go("pin")} />
        <div className="row"><Toggle label={t("advancedMode")} hint={t("advancedHint")} on={prefs.advanced} onChange={(v) => setPrefs({ advanced: v })} /></div>
        <Row label={t("glossary")} onClick={() => go("glossary")} />
        {url && <Row label={t("openSheet")} sub={t("openSheetHint")} onClick={() => window.open(url, "_blank", "noopener")} />}
        <Row label={isDemo ? t("leaveDemo") : t("signOut")} danger onClick={() => { if (confirm(isDemo ? t("leaveDemoConfirm") : t("signOutConfirm"))) logout(); }} />
      </div>
      <div className="muted small" style={{ textAlign: "center", margin: "18px 0" }}>MyAccount · <a href="../privacy.html">{t("privacy")}</a> · <a href="../terms.html">{t("terms")}</a></div>
    </div>
  );
}

export function Suppliers() {
  const { t, books, go, role } = useApp();
  if (!books) return null;
  return (
    <Screen title={t("suppliers")} right={role !== "accountant" ? <button className="btn small" onClick={() => go("contact", { kind: "supplier" })}>+</button> : undefined}>
      <ContactList books={books} kind="supplier" />
    </Screen>
  );
}

// ---------- Business details ----------

export function BusinessDetails() {
  const { t, books, saveCompany, back, showToast } = useApp();
  const [c, setC] = useState<Company | null>(books?.company || null);
  if (!c) return null;
  const set = (p: Partial<Company>) => setC({ ...c, ...p });
  const f = (k: keyof Company, label: string, mode?: "tel" | "email" | "numeric") => (
    <Field label={label}><input className="input" inputMode={mode === "numeric" ? "numeric" : mode} type={mode === "email" ? "email" : "text"} value={String(c[k] ?? "")} onChange={(e) => set({ [k]: e.target.value } as Partial<Company>)} /></Field>
  );
  return (
    <Screen title={t("businessDetails")}>
      {f("name", t("businessName"))}
      {f("ssm_no", t("ssmNo"))}
      {f("phone", t("phone"), "tel")}
      {f("email", t("email"), "email")}
      {f("address_1", t("address"))}
      {f("address_2", "")}
      <div className="grid2">{f("postcode", t("postcode"), "numeric")}{f("city", t("city"))}</div>
      {f("state", t("stateLabel"))}
      <Field label={t("fyStart")}>
        <select className="input" value={c.fy_start_month} onChange={(e) => set({ fy_start_month: Number(e.target.value) })}>
          {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{new Date(2026, i, 1).toLocaleString(undefined, { month: "long" })}</option>)}
        </select>
      </Field>
      <button className="btn" onClick={async () => { await saveCompany(c); showToast(t("saved")); back(); }}>{t("save")}</button>
    </Screen>
  );
}

// ---------- Tax: SST and e-Invoice ----------

export function TaxSettings() {
  const { t, books, saveCompany, saveSettings, back, showToast } = useApp();
  const [c, setC] = useState<Company | null>(books?.company || null);
  const [s, setS] = useState<Settings | null>(books?.settings || null);
  if (!c || !s) return null;
  return (
    <Screen title={t("taxSettings")}>
      <Toggle label={t("sstRegistered")} hint={t("sstHint")} on={c.sst_registered} onChange={(v) => setC({ ...c, sst_registered: v })} />
      {c.sst_registered && (
        <>
          <Field label={t("sstNo")}><input className="input" value={c.sst_no} onChange={(e) => setC({ ...c, sst_no: e.target.value })} /></Field>
          <Field label={t("sstRate")}>
            <Seg<string> value={String(s.sst_service_rate_bp)} onChange={(v) => setS({ ...s, sst_service_rate_bp: Number(v) })} options={[{ v: "600", label: "6%" }, { v: "800", label: "8%" }]} />
          </Field>
          <Toggle label={t("pricesIncludeSst")} on={s.prices_include_sst} onChange={(v) => setS({ ...s, prices_include_sst: v })} />
        </>
      )}
      <Toggle label={t("einvoice")} hint={t("einvoiceHint")} on={c.einvoice_enabled} onChange={(v) => setC({ ...c, einvoice_enabled: v })} />
      {c.einvoice_enabled && (
        <>
          <Field label={t("tin")}><input className="input" value={c.tin} onChange={(e) => setC({ ...c, tin: e.target.value })} /></Field>
          <Field label={t("msic")}><input className="input" inputMode="numeric" value={c.msic_code} onChange={(e) => setC({ ...c, msic_code: e.target.value })} /></Field>
          <div className="soft small">{t("einvoiceNote")}</div>
        </>
      )}
      <button className="btn" style={{ marginTop: 12 }} onClick={async () => { await saveCompany(c); await saveSettings(s); showToast(t("saved")); back(); }}>{t("save")}</button>
    </Screen>
  );
}

// ---------- Document settings ----------

export function DocSettings() {
  const { t, books, saveSettings, back, showToast } = useApp();
  const [s, setS] = useState<Settings | null>(books?.settings || null);
  if (!s) return null;
  const pre = (k: keyof Settings, label: string) => (
    <Field label={label}><input className="input" value={String(s[k])} maxLength={6} onChange={(e) => setS({ ...s, [k]: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") } as Settings)} /></Field>
  );
  return (
    <Screen title={t("docSettings")}>
      <div className="grid2">{pre("doc_prefix_INV", t("docINV"))}{pre("doc_prefix_CS", t("docCS"))}{pre("doc_prefix_DO", t("docDO"))}{pre("doc_prefix_OR", t("docOR"))}</div>
      <div className="muted small" style={{ marginBottom: 12 }}>{t("numberExample", { n: `${s.doc_prefix_INV}-2612-0001` })}</div>
      <Field label={t("paymentTerms")}><input className="input" inputMode="numeric" value={s.payment_terms_days} onChange={(e) => setS({ ...s, payment_terms_days: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
      <Field label={t("docLanguage")}>
        <Seg<string> value={s.doc_language} onChange={(v) => setS({ ...s, doc_language: v as Settings["doc_language"] })} options={LANGS.map((l) => ({ v: l.v, label: l.label }))} />
      </Field>
      <Field label={t("bankDetails")} hint={t("bankDetailsHint")}><textarea className="input" value={s.bank_details} onChange={(e) => setS({ ...s, bank_details: e.target.value })} /></Field>
      <Field label={t("docNotes")}><textarea className="input" value={s.doc_notes} onChange={(e) => setS({ ...s, doc_notes: e.target.value })} /></Field>
      <Toggle label={t("cashRounding")} hint={t("cashRoundingHint")} on={s.cash_rounding} onChange={(v) => setS({ ...s, cash_rounding: v })} />
      <Field label={t("smallItemLimit")} hint={t("smallItemHint")}><MoneyInput value={s.fixed_asset_threshold_sen} onChange={(v) => setS({ ...s, fixed_asset_threshold_sen: v })} /></Field>
      <button className="btn" onClick={async () => { await saveSettings(s); showToast(t("saved")); back(); }}>{t("save")}</button>
    </Screen>
  );
}

// ---------- Categories (chart of accounts) ----------

const RANGES: { cls: AccountClass; from: string; to: string; key: "catIncome" | "catCost" | "catExpense" | "catMoney" }[] = [
  { cls: "revenue", from: "4000", to: "4799", key: "catIncome" },
  { cls: "cost", from: "5000", to: "5899", key: "catCost" },
  { cls: "expense", from: "6000", to: "6899", key: "catExpense" },
  { cls: "asset", from: "1010", to: "1090", key: "catMoney" },
];

export function Categories() {
  const { t, books, upsert, lang, showToast } = useApp();
  const [edit, setEdit] = useState<Account | null>(null);
  const [adding, setAdding] = useState<(typeof RANGES)[number] | null>(null);
  const [nm, setNm] = useState("");
  if (!books) return null;
  const startAdd = (r: (typeof RANGES)[number]) => { setAdding(r); setEdit(null); setNm(""); };
  const commit = async () => {
    const name = nm.trim();
    if (!name) return;
    if (edit) {
      const k = lang === "ms" ? "name_ms" : lang === "zh" ? "name_zh" : "name_en";
      await upsert("accounts", { ...edit, [k]: name });
    } else if (adding) {
      const code = nextFreeCode(books.accounts, adding.from, adding.to);
      if (!code) return;
      const a: Account = { code, name_en: name, name_ms: name, name_zh: name, class: adding.cls, cf_group: adding.key === "catMoney" ? "money" : "op", is_money: adding.key === "catMoney", is_system: false, hidden: false, sort: Number(code) };
      await upsert("accounts", a);
    }
    showToast(t("saved"));
    setEdit(null);
    setAdding(null);
  };
  return (
    <Screen title={t("categories")}>
      <div className="soft small" style={{ marginBottom: 12 }}>{t("categoriesHint")}</div>
      {RANGES.map((r) => {
        const list = books.accounts.filter((a) => a.class === r.cls && a.code >= r.from && a.code <= r.to && (r.key !== "catMoney" || a.is_money)).sort((a, b) => a.code.localeCompare(b.code));
        return (
          <div key={r.key}>
            <div className="section spread"><span>{t(r.key)}</span><button className="link" onClick={() => startAdd(r)}>+ {t("add")}</button></div>
            <div className="list">
              {list.map((a) => (
                <div className="row" key={a.code}>
                  <div className="grow"><div className={`title ${a.hidden ? "muted" : ""}`}>{accName(a, lang)}</div><div className="meta">{a.code}{a.hidden ? ` · ${t("hidden")}` : ""}</div></div>
                  <button className="link" onClick={() => { setEdit(a); setAdding(null); setNm(accName(a, lang)); }}>{t("rename")}</button>
                  {!a.is_system && <button className="link" onClick={() => upsert("accounts", { ...a, hidden: !a.hidden })}>{a.hidden ? t("show") : t("hide")}</button>}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {(edit || adding) && (
        <div className="sheetbg" onClick={() => { setEdit(null); setAdding(null); }}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h3>{edit ? t("rename") : t("newCategory")}</h3>
            <input className="input" autoFocus value={nm} onChange={(e) => setNm(e.target.value)} />
            <button className="btn" style={{ marginTop: 12 }} onClick={commit}>{t("save")}</button>
          </div>
        </div>
      )}
    </Screen>
  );
}

// ---------- Staff & access ----------

export function Staff() {
  const { t, books, store, upsert, showToast, isDemo } = useApp();
  const [role, setRole] = useState<Role>("staff");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!books || !store) return null;
  const session = store instanceof GoogleStore ? store.session : null;
  const sendLink = async (u: User, link: string) => {
    const msg = t("inviteMessage", { name: u.name, company: books.company.name, link });
    await shareText(msg);
  };
  const invite = async () => {
    setErr("");
    if (!name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setErr(t("errInvite"));
    if (!session) return setErr(t("demoNoInvite"));
    setBusy(true);
    try {
      const r = await inviteUser(session, books, { role, name: name.trim(), email });
      await upsert("users", r.user);
      showToast(t("invited"));
      setName("");
      setEmail("");
      await sendLink(r.user, r.link);
    } catch (e) {
      setErr((e as Error).message === "no_slot" ? t("errNoSlot") : t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (u: User) => {
    if (!confirm(t("removeConfirm", { name: u.name }))) return;
    if (session) await removeUser(session, books, u);
    await upsert("users", { ...u, status: "removed", removed_at: nowISO() });
    showToast(t("removed"));
  };
  const people = books.users.filter((u) => u.status === "active" && u.role !== "owner");
  return (
    <Screen title={t("staffAccess")}>
      <div className="soft small" style={{ marginBottom: 12 }}>{t("staffHint")}</div>
      {people.length > 0 && (
        <div className="list">
          {people.map((u) => (
            <div className="row" key={u.user_id}>
              <div className="grow"><div className="title">{u.name}</div><div className="meta">{u.email} · {t(`role_${u.role}`)}</div></div>
              {session && <button className="link" onClick={() => sendLink(u, inviteLink(session, u, books))}>{t("resendLink")}</button>}
              <button className="link danger" onClick={() => remove(u)}>{t("remove")}</button>
            </div>
          ))}
        </div>
      )}
      <div className="section">{t("invitePerson")}</div>
      <Seg<Role> value={role} onChange={setRole} options={[{ v: "staff", label: t("role_staff") }, { v: "accountant", label: t("role_accountant") }]} />
      <div className="muted small" style={{ margin: "8px 0" }}>{role === "staff" ? t("staffCan") : t("accountantCan")}</div>
      <Field label={t("name")}><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t("gmailAddress")}><input className="input" type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      {err && <div className="danger" role="alert">{err}</div>}
      {isDemo && <div className="muted small">{t("demoNoInvite")}</div>}
      <button className="btn" disabled={busy} onClick={invite}>{busy ? t("saving") : t("inviteSend")}</button>
    </Screen>
  );
}

// ---------- Smart Scan key (owner only, kept in the owner's private file) ----------

export function Scanning() {
  const { t, store, showToast, back } = useApp();
  const [p, setP] = useState<PrivateSettings | null>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    store?.getPrivate().then(setP).catch(() => setP(defaultPrivate()));
  }, [store]);
  if (!p) return <Screen title={t("smartScan")}><div className="empty">…</div></Screen>;
  const s = p.smart_scan;
  const set = (x: Partial<PrivateSettings["smart_scan"]>) => setP({ ...p, smart_scan: { ...s, ...x } });
  return (
    <Screen title={t("smartScan")}>
      <div className="soft small" style={{ marginBottom: 12 }}>{t("smartScanExplain")}</div>
      <Toggle label={t("smartScanOn")} on={s.enabled} onChange={(v) => set({ enabled: v, free_tier_notice_accepted_at: v ? s.free_tier_notice_accepted_at || nowISO() : s.free_tier_notice_accepted_at })} />
      <Field label={t("geminiKey")} hint={t("geminiKeyHint")}>
        <div className="btnrow">
          <input className="input" style={{ flex: 1 }} type={show ? "text" : "password"} autoComplete="off" autoCapitalize="none" value={s.api_key} onChange={(e) => set({ api_key: e.target.value.trim() })} />
          <button className="btn secondary small" onClick={() => setShow(!show)}>{show ? t("hide") : t("show")}</button>
        </div>
      </Field>
      <a className="link" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">{t("getGeminiKey")}</a>
      <div className="muted small" style={{ margin: "10px 0" }}>{t("freeTierNotice")}</div>
      <button className="btn" onClick={async () => { await store!.setPrivate(p); showToast(t("saved")); back(); }}>{t("save")}</button>
    </Screen>
  );
}

export function PinScreen() {
  const { t, prefs, setPrefs, back, showToast } = useApp();
  if (prefs.pinHash)
    return (
      <Screen title={t("pinLock")}>
        <div className="soft">{t("pinIsOn")}</div>
        <button className="btn danger" style={{ marginTop: 12 }} onClick={() => { setPrefs({ pinHash: "" }); showToast(t("pinOff")); back(); }}>{t("turnOffPin")}</button>
      </Screen>
    );
  return <Screen title={t("pinLock")}><PinSetup onDone={back} /></Screen>;
}

export function Glossary() {
  const { t } = useApp();
  const terms = ["gIncome", "gCost", "gExpense", "gProfit", "gAsset", "gLiability", "gEquity", "gDrawings", "gReceivable", "gPayable", "gDoubleEntry"] as const;
  return (
    <Screen title={t("glossary")}>
      <div className="list">
        {terms.map((k) => {
          const [head, ...rest] = t(k).split(" — ");
          return (
            <div className="row" key={k} style={{ display: "block" }}>
              <div className="title">{head}</div>
              <div className="meta" style={{ whiteSpace: "normal" }}>{rest.join(" — ")}</div>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}

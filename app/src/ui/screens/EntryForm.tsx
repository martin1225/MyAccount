// Entry form for every entry type + Check-the-details after a scan (S9).
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../../state/app";
import { AccountSelect, Badge, Field, MoneyInput, Screen, Spinner, Sheet } from "../components";
import { accountsFor, badgeFor, contactName, entryLabel, moneyAccounts } from "../helpers";
import { effectLines } from "./Money";
import { buildJournal, legsFor, EntryError, type EntryInput, type Leg } from "../../domain/journal";
import { allocateOldestFirst, balances, openItems } from "../../domain/reports";
import { billDocument, receiptDocument } from "../../domain/documents";
import type { Books, Contact, EntryType } from "../../domain/types";
import { addDays, cls, fmtRM, normaliseKey, nowISO, todayMY, ulid } from "../../lib/util";
import { basicScan, prepareImage, smartScan, CATEGORY_HINT_ACCOUNT } from "../../platform/scan";
import type { ScanResult } from "../../platform/receiptParser";
import type { Key } from "../../locales/en";

const DEFAULT_ACC: Partial<Record<EntryType, string>> = {
  E01: "4000", E04: "4900", E05: "5000", E06: "6999", E07: "6999", E09: "1500", E11: "6999",
};

function catKind(type: EntryType): Parameters<typeof accountsFor>[1] | null {
  switch (type) {
    case "E01": return "sales";
    case "E04": return "income";
    case "E05": return "cost";
    case "E06": case "E07": case "E11": return "costexp";
    case "E09": return "asset";
    default: return null;
  }
}

const HAS_MONEY: EntryType[] = ["E01", "E03", "E04", "E05", "E06", "E08", "E09", "E10", "E12", "E13", "E14", "E15", "E17"];
const CUSTOMER: EntryType[] = ["E03"];
const SUPPLIER: EntryType[] = ["E05", "E06", "E07", "E08", "E09", "E11"];

export interface FormPrefill {
  type?: EntryType;
  amountSen?: number;
  date?: string;
  description?: string;
  contactId?: string;
  accountCode?: string;
  documentId?: string;
  scan?: ScanResult & { categoryHint?: string };
  photo?: Blob;
  supplierName?: string;
}

export function EntryForm({ prefill }: { prefill: FormPrefill }) {
  const { t, lang, books, store, save, back, showToast, upsert, prefs, role } = useApp();
  const scan = prefill.scan;
  const [type, setType] = useState<EntryType>(prefill.type || "E06");
  const [date, setDate] = useState(prefill.date || scan?.date || todayMY());
  const [amount, setAmount] = useState(prefill.amountSen ?? scan?.totalSen ?? 0);
  const [desc, setDesc] = useState(prefill.description || scan?.supplier || "");
  const [contactId, setContactId] = useState(prefill.contactId || "");
  const [money, setMoney] = useState("1000");
  const [toMoney, setToMoney] = useState("1010");
  const [payLater, setPayLater] = useState(type === "E07");
  const [account, setAccount] = useState(prefill.accountCode || DEFAULT_ACC[type] || "");
  const [reason, setReason] = useState<string>("");
  const [fees, setFees] = useState(0);
  const [interest, setInterest] = useState(0);
  const [dueDays, setDueDays] = useState(30);
  const [supplierRef, setSupplierRef] = useState("");
  const [manual, setManual] = useState<Leg[]>([{ code: "", dr: 0, cr: 0 }, { code: "", dr: 0, cr: 0 }]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [newContact, setNewContact] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const touched = useRef(false);

  const sdn = books?.company.structure === "sdn";
  const effType: EntryType = type === "E06" && payLater ? "E07" : type;

  // Suggest a category from the supplier's last entry, or from Smart Scan.
  useEffect(() => {
    if (!books || touched.current) return;
    const name = contactId ? books.contacts.find((c) => c.contact_id === contactId)?.name || "" : prefill.supplierName || scan?.supplier || "";
    const mem = name ? books.supplierMemory.find((m) => m.supplier_key === normaliseKey(name)) : undefined;
    const contact = books.contacts.find((c) => c.contact_id === contactId);
    if (mem?.account_code && (type === "E06" || type === "E05" || type === "E07")) {
      setAccount(mem.account_code);
      setReason(t("reasonLastTime"));
      if (mem.contact_id && !contactId) setContactId(mem.contact_id);
    } else if (contact?.default_account_code && SUPPLIER.includes(type)) {
      setAccount(contact.default_account_code);
      setReason(t("reasonLastTime"));
    } else if (scan?.categoryHint && CATEGORY_HINT_ACCOUNT[scan.categoryHint]) {
      const code = CATEGORY_HINT_ACCOUNT[scan.categoryHint];
      if (books.accounts.some((a) => a.code === code && !a.hidden)) {
        setAccount(code);
        setReason(t("reasonTemplate"));
        if (code.startsWith("5")) setType("E05");
        if (code.startsWith("15")) setType("E09");
      }
    }
  }, [books, contactId]); // eslint-disable-line react-hooks/exhaustive-deps

  const contactKind = CUSTOMER.includes(type) ? "customer" : SUPPLIER.includes(type) ? "supplier" : null;
  const contacts = useMemo(
    () => (books ? books.contacts.filter((c) => !c.hidden && (!contactKind || c.kind === contactKind || c.kind === "both")).sort((a, b) => a.name.localeCompare(b.name)) : []),
    [books, contactKind],
  );
  const open = useMemo(() => {
    if (!books || !contactId) return [];
    if (type === "E03") return openItems(books, "INV", date).filter((i) => i.doc.contact_id === contactId);
    if (type === "E08") return openItems(books, "BILL", date).filter((i) => i.doc.contact_id === contactId);
    return [];
  }, [books, contactId, type, date]);
  const owed = open.reduce((a, i) => a + i.outstanding, 0);

  if (!books || !store) return null;

  const input: EntryInput = {
    type: effType,
    date,
    description: desc.trim() || entryLabel(effType, t, sdn),
    contactId,
    amountSen: amount,
    moneyCode: money,
    toMoneyCode: toMoney,
    accountCode: account,
    payLater: (type === "E05" || type === "E09") && payLater,
    feesSen: fees,
    interestSen: interest,
    manual,
  };
  let legs: Leg[] = [];
  try {
    legs = legsFor(input, books.company.structure).filter((l) => l.dr || l.cr);
  } catch {
    legs = [];
  }
  const preview = amount > 0 || type === "E16" ? effectLines(books, legs.map((l) => ({ account_code: l.code, debit_sen: l.dr, credit_sen: l.cr, contact_id: l.contact })), t, lang) : [];

  const smallItem = type === "E09" && amount > 0 && amount < books.settings.fixed_asset_threshold_sen;
  const directorWarn = (() => {
    if (!sdn || type !== "E12") return false;
    const bal = balances(books, date).get("2200") || 0;
    return bal + amount > 0; // would become a debit balance
  })();
  const kind = catKind(type);
  const yellow = (f: "total" | "date" | "supplier") => Boolean(scan && !scan.confident[f] && !checked[f]);

  const submit = async () => {
    setErr("");
    if (type !== "E16" && amount <= 0) return setErr(t("errAmount"));
    if (kind && !account) return setErr(t("errCategory"));
    if ((effType === "E07" || effType === "E08" || effType === "E03" || (input.payLater && SUPPLIER.includes(type))) && !contactId) return setErr(t("errContact"));
    if (type === "E15" && money === toMoney) return setErr(t("errSameAccount"));
    if ((type === "E03" || type === "E08") && open.length && amount > owed) return setErr(t("overpayBlocked", { amount: fmtRM(owed) }));
    setBusy(true);
    try {
      const meta = { userId: store.userId, source: store.inbox ? `inbox:${store.userId}` : "owner", inbox: store.inbox, scanMethod: (scan?.method || "none") as "none" | "basic" | "smart", einvoiceUin: scan?.uin || "" };
      const b = buildJournal(input, books.company.structure, meta);
      const jid = b.journal.journal_id;
      const at = nowISO();
      if (effType === "E07") {
        const bill = billDocument(jid, date, addDays(date, dueDays), contactId, amount, supplierRef, meta);
        b.journal.document_id = bill.document_id;
        b.documents.push(bill);
      }
      if (type === "E03" || type === "E08") {
        const items = prefill.documentId ? [...open.filter((i) => i.doc.document_id === prefill.documentId), ...open.filter((i) => i.doc.document_id !== prefill.documentId)] : open;
        for (const a of allocateOldestFirst(items, contactId, amount)) {
          b.allocations.push({ allocation_id: ulid(), payment_journal_id: jid, document_id: a.document_id, amount_sen: a.amount, created_at: at, created_by: store.userId, ...(store.inbox ? { status: "pending" as const } : {}) });
        }
      }
      if (type === "E03") {
        const used = books.documents.map((d) => d.doc_number);
        const or = receiptDocument(jid, date, contactId, amount, { settings: books.settings, slot: store.slot, usedNumbers: used, meta }, books.settings.doc_language);
        b.journal.document_id = or.document_id;
        b.documents.push(or);
      }
      const photo = prefill.photo ? await prepareImage(prefill.photo, 1600, 0.8) : undefined;
      await save(b, photo ? { blob: photo, name: `${date} ${desc || effType}.jpg` } : undefined);
      // Remember the supplier's category for next time (ACCOUNTING_DESIGN §4.2).
      const supplier = contactId ? books.contacts.find((c) => c.contact_id === contactId)?.name : scan?.supplier;
      if (supplier && account && SUPPLIER.includes(type)) {
        upsert("supplierMemory", { supplier_key: normaliseKey(supplier), contact_id: contactId, entry_type: effType, account_code: account, updated_at: at, updated_by: store.userId }).catch(() => undefined);
      }
      showToast(t("saved"));
      back();
    } catch (e) {
      if (e instanceof EntryError) setErr(e.code === "contact_required" ? t("errContact") : t("errUnbalanced"));
      else setErr(t("errStaffSave"));
    } finally {
      setBusy(false);
    }
  };

  const b = badgeFor(effType, t);
  const moneyList = moneyAccounts(books);
  const payOptions = type === "E05" || type === "E06" || type === "E09";

  return (
    <Screen title={scan ? t("scanTitle") : entryLabel(type, t, sdn)} sub={scan ? (scan.method === "smart" ? t("scanSmart") : t("scanBasic")) : t(`${type}t` as Key)}>
      {prefill.photo && <PhotoPreview blob={prefill.photo} />}
      {scan && Object.values(scan.confident).some((v) => !v) && <div className="attn small" style={{ marginBottom: 12 }}>{t("scanCheckYellow")}</div>}
      {scan && (
        <Field label={t("addTitle")}>
          <select className="input" value={type} onChange={(e) => { setType(e.target.value as EntryType); touched.current = true; }}>
            {(["E06", "E05", "E09", "E11", "E01", "E04"] as EntryType[]).map((x) => <option key={x} value={x}>{entryLabel(x, t, sdn)}</option>)}
          </select>
        </Field>
      )}
      <div style={{ marginBottom: 12 }}><Badge cls={b.cls}>{b.text}</Badge></div>

      {type !== "E16" && (
        <Field label={type === "E01" ? t("sales") : t("amount")}>
          <MoneyInput value={amount} onChange={(v) => { setAmount(v); setChecked({ ...checked, total: true }); }} check={yellow("total")} autoFocus={!scan && !prefill.amountSen} label={t("amount")} />
        </Field>
      )}
      {type === "E01" && (
        <Field label={t("feesDeducted")} hint={fees ? t("receivedAmount", { amount: fmtRM(amount - fees) }) : t("feesHint")}>
          <MoneyInput value={fees} onChange={setFees} />
        </Field>
      )}
      {type === "E14" && (
        <Field label={t("interestPart")} hint={t("interestHint")}><MoneyInput value={interest} onChange={setInterest} /></Field>
      )}

      {contactKind && (
        <Field label={contactKind === "customer" ? t("customer") : t("supplier")}>
          <div className="btnrow">
            <select className={cls("input", yellow("supplier") && !contactId && "check")} value={contactId} onChange={(e) => { setContactId(e.target.value); touched.current = false; }} style={{ flex: 1 }}>
              <option value="">{t("pickContact")}</option>
              {contacts.map((c) => <option key={c.contact_id} value={c.contact_id}>{c.name}</option>)}
            </select>
            <button className="btn secondary small" onClick={() => setNewContact(true)}>{t("newContact")}</button>
          </div>
        </Field>
      )}
      {open.length > 0 && (
        <div className="card flat">
          <div className="small muted" style={{ marginBottom: 6 }}>{type === "E03" ? t("invoicesToPay") : t("billsToPay")} · {t("oldestFirst")}</div>
          {open.map((i) => (
            <div className="spread small" key={i.doc.document_id}>
              <span>{i.doc.doc_number || i.doc.supplier_ref || i.doc.doc_date}</span>
              <span>{t("outstanding", { amount: fmtRM(i.outstanding) })}</span>
            </div>
          ))}
          <button className="link" onClick={() => setAmount(owed)}>{t("fullAmount")}: {fmtRM(owed)}</button>
        </div>
      )}

      {kind && (
        <Field label={type === "E01" ? t("salesCategory") : t("category")} hint={reason ? t("suggestedBecause", { reason }) : undefined}>
          <AccountSelect books={books} value={account} onChange={(c) => { setAccount(c); setReason(""); touched.current = true; }} options={accountsFor(books, kind)} label={t("category")} />
        </Field>
      )}

      {HAS_MONEY.includes(type) && type !== "E15" && (
        <Field label={["E01", "E03", "E04", "E10", "E13"].includes(type) ? t("paidInto") : t("paidFrom")}>
          <select className="input" value={payOptions && payLater ? "later" : money} onChange={(e) => { if (e.target.value === "later") setPayLater(true); else { setPayLater(false); setMoney(e.target.value); } }}>
            {moneyList.map((a) => <option key={a.code} value={a.code}>{a[lang === "ms" ? "name_ms" : lang === "zh" ? "name_zh" : "name_en"]}</option>)}
            {payOptions && role === "owner" && <option value="later">{t("notPaidYet")}</option>}
          </select>
        </Field>
      )}
      {type === "E15" && (
        <div className="grid2">
          <Field label={t("moveFrom")}>
            <select className="input" value={money} onChange={(e) => setMoney(e.target.value)}>{moneyList.map((a) => <option key={a.code} value={a.code}>{a.name_en}</option>)}</select>
          </Field>
          <Field label={t("moveTo")}>
            <select className="input" value={toMoney} onChange={(e) => setToMoney(e.target.value)}>{moneyList.map((a) => <option key={a.code} value={a.code}>{a.name_en}</option>)}</select>
          </Field>
        </div>
      )}
      {effType === "E07" && (
        <div className="grid2">
          <Field label={t("paymentTerms")}><input className="input" inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
          <Field label={t("supplierRef")}><input className="input" value={supplierRef} onChange={(e) => setSupplierRef(e.target.value)} /></Field>
        </div>
      )}

      <Field label={t("date")}>
        <input className={cls("input", yellow("date") && "check")} type="date" value={date} onChange={(e) => { setDate(e.target.value); setChecked({ ...checked, date: true }); }} />
      </Field>
      <Field label={t("description")}>
        <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={entryLabel(type, t, sdn)} />
      </Field>

      {type === "E16" && <ManualLines books={books} legs={manual} setLegs={setManual} advanced={prefs.advanced} />}

      {smallItem && (
        <div className="attn" style={{ marginBottom: 12 }}>
          {t("smallItem")}
          <div className="btnrow" style={{ marginTop: 8 }}>
            <button className="btn small" onClick={() => { setType("E06"); setAccount(books.company.template === "fnb" ? "6520" : "6530"); }}>{t("recordAsExpense")}</button>
          </div>
        </div>
      )}
      {directorWarn && <div className="attn" style={{ marginBottom: 12 }}>{t("directorWarning")}</div>}

      {preview.length > 0 && (
        <div className="soft" style={{ marginBottom: 12 }}>
          <b>{t("effectPreview")}</b>
          <ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>{preview.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>
      )}
      {err && <div className="danger" style={{ marginBottom: 12 }} role="alert">{err}</div>}
      <div className="footer-actions">
        <button className="btn" onClick={submit} disabled={busy}>{busy ? t("saving") : t("save")}</button>
      </div>
      {newContact && (
        <ContactQuick
          kind={contactKind === "customer" ? "customer" : "supplier"}
          initialName={scan?.supplier || desc}
          onClose={() => setNewContact(false)}
          onSaved={(c) => { setContactId(c.contact_id); setNewContact(false); }}
        />
      )}
    </Screen>
  );
}

function ManualLines({ books, legs, setLegs, advanced }: { books: Books; legs: Leg[]; setLegs: (l: Leg[]) => void; advanced: boolean }) {
  const { t } = useApp();
  const dr = legs.reduce((a, l) => a + l.dr, 0);
  const cr = legs.reduce((a, l) => a + l.cr, 0);
  const set = (i: number, p: Partial<Leg>) => setLegs(legs.map((l, j) => (j === i ? { ...l, ...p } : l)));
  return (
    <div className="card flat">
      <h3>{t("manualLines")}</h3>
      {legs.map((l, i) => (
        <div key={i} className="item">
          <AccountSelect books={books} value={l.code} onChange={(c) => set(i, { code: c })} options={books.accounts.filter((a) => !a.hidden || advanced)} label={t("account")} />
          <div className="grid2" style={{ marginTop: 8 }}>
            <MoneyInput value={l.dr} onChange={(v) => set(i, { dr: v, cr: v ? 0 : l.cr })} label={t("debit")} />
            <MoneyInput value={l.cr} onChange={(v) => set(i, { cr: v, dr: v ? 0 : l.dr })} label={t("credit")} />
          </div>
        </div>
      ))}
      <button className="link" onClick={() => setLegs([...legs, { code: "", dr: 0, cr: 0 }])}>{t("addLine")}</button>
      <div className={dr === cr && dr > 0 ? "soft small" : "attn small"}>{t("debit")} {fmtRM(dr)} · {t("credit")} {fmtRM(cr)}</div>
    </div>
  );
}

function PhotoPreview({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  if (!url) return null;
  return blob.type === "application/pdf" ? <div className="card small">📄 PDF</div> : <img className="photo" src={url} alt="" style={{ marginBottom: 12 }} />;
}

export function ContactQuick({ kind, initialName, onClose, onSaved }: { kind: Contact["kind"]; initialName?: string; onClose: () => void; onSaved: (c: Contact) => void }) {
  const { t, upsert, store, books } = useApp();
  const [name, setName] = useState(initialName || "");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const saveIt = async () => {
    if (!name.trim() || !store) return;
    setBusy(true);
    const at = nowISO();
    const c: Contact = {
      contact_id: ulid(), kind, name: name.trim(), phone, email: "", address: "", tin: "", id_or_brn: "", sst_no: "",
      payment_terms_days: "", default_account_code: "", hidden: false, created_by: store.userId, created_at: at, updated_by: store.userId, updated_at: at,
    };
    try {
      await upsert("contacts", c);
      onSaved(c);
    } finally {
      setBusy(false);
    }
  };
  void books;
  return (
    <Sheet title={kind === "customer" ? t("newCustomer") : t("newSupplier")} onClose={onClose}>
      <Field label={t("name")}><input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={`${t("phone")} (${t("optional")})`}><input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <button className="btn" disabled={busy || !name.trim()} onClick={saveIt}>{t("save")}</button>
    </Sheet>
  );
}

/** Scan flow: camera / file → Basic or Smart Scan → Check the details. */
export function ScanFlow({ upload }: { upload?: boolean }) {
  const { t, lang, store, back, go, showToast, role } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"pick" | "reading">("pick");
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => inputRef.current?.click(), 150);
    return () => clearTimeout(id);
  }, []);
  const onFile = async (file: File | undefined) => {
    if (!file || !store) return;
    setState("reading");
    let result: (ScanResult & { categoryHint?: string }) | null = null;
    try {
      if (file.type.startsWith("image/")) {
        const priv = role === "owner" ? await store.getPrivate().catch(() => null) : null;
        if (priv?.smart_scan.enabled && priv.smart_scan.api_key) {
          try {
            result = await smartScan(file, priv.smart_scan.api_key, priv.smart_scan.model);
          } catch {
            showToast(t("scanSmartFailed"));
          }
        }
        if (!result) result = await basicScan(file, lang, setProgress);
      }
    } catch {
      showToast(t("scanFailed"));
    }
    back();
    setTimeout(
      () =>
        go("form", {
          prefill: {
            type: role === "staff" ? "E01" : "E06",
            photo: file,
            scan: result || { supplier: "", date: "", totalSen: 0, taxSen: 0, uin: "", confident: { supplier: false, date: false, total: false }, method: "basic" },
            supplierName: result?.supplier,
          } satisfies FormPrefill,
        }),
      50,
    );
  };
  return (
    <Screen title={t("addScan")}>
      <input ref={inputRef} type="file" accept={upload ? "image/*,application/pdf" : "image/*"} {...(upload ? {} : { capture: "environment" })} style={{ display: "none" }} onChange={(e) => onFile(e.target.files?.[0])} />
      {state === "reading" ? (
        <>
          <Spinner text={t("scanning")} />
          {progress > 0 && <div className="meter" style={{ maxWidth: 240, margin: "0 auto" }}><i style={{ width: `${progress * 100}%` }} /></div>}
        </>
      ) : (
        <div className="stack">
          <button className="btn" onClick={() => inputRef.current?.click()}>📷 {upload ? t("addUpload") : t("addScan")}</button>
          <button className="btn ghost" onClick={() => { back(); setTimeout(() => go("form", { type: role === "staff" ? "E01" : "E06" }), 50); }}>{t("typeInstead")}</button>
        </div>
      )}
    </Screen>
  );
}

export { contactName };

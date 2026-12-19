import { useMemo, useState } from "react";
import { useApp } from "../../state/app";
import { AccountSelect, Badge, Field, MoneyInput, Screen, Seg, Toggle } from "../components";
import { accountsFor, companyAddress, contactName, docStatus, docTypeLabel, moneyAccounts } from "../helpers";
import { ContactQuick } from "./EntryForm";
import { computeTotals, issueDocument, nextDocNumber, prefixFor, type DraftLine } from "../../domain/documents";
import { buildReversal, voidedIds } from "../../domain/journal";
import { openItems } from "../../domain/reports";
import type { Books, Contact, Document, Product } from "../../domain/types";
import { addDays, fmtDate, fmtRM, nowISO, todayMY, ulid } from "../../lib/util";
import { renderPdf, shareFile, type PdfRow } from "../../platform/pdf";
import { makeT } from "../../lib/i18n";
import type { Key } from "../../locales/en";

type SalesTab = "docs" | "customers" | "products";

export function Sales() {
  const { t, lang, books, go, role } = useApp();
  const [tab, setTab] = useState<SalesTab>("docs");
  const [q, setQ] = useState("");
  const today = todayMY();
  if (!books) return null;
  const staff = role === "staff";
  const docs = books.documents
    .filter((d) => d.doc_type !== "BILL")
    .filter((d) => !q || `${d.doc_number} ${contactName(books, d.contact_id, t)}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.doc_date + b.created_at).localeCompare(a.doc_date + a.created_at));
  const owed = openItems(books, "INV", today).reduce((a, i) => a + i.outstanding, 0);
  return (
    <div className="page">
      <div className="top">
        <h1>{staff ? t("tabMySales") : t("salesTitle")}</h1>
        {role !== "accountant" && <button className="btn small" onClick={() => go(tab === "docs" ? "newdoc" : tab === "customers" ? "contact" : "product", { type: "INV" })}>+ {t("newDoc")}</button>}
      </div>
      {!staff && (
        <Seg<SalesTab> value={tab} onChange={setTab} options={[{ v: "docs", label: t("documents") }, { v: "customers", label: t("customers") }, { v: "products", label: t("products") }]} />
      )}
      {tab === "docs" && (
        <>
          {!staff && owed > 0 && (
            <button className="card row" style={{ border: 0 }} onClick={() => go("aging", { kind: "INV" })}>
              <span className="grow">{t("customerOwesTotal", { amount: "" })}</span>
              <span className="mid">{fmtRM(owed)}</span>
            </button>
          )}
          <input className="input" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} aria-label={t("search")} />
          {docs.length === 0 ? (
            <div className="empty">{t("noDocs")}</div>
          ) : (
            <div className="list">
              {docs.slice(0, 200).map((d) => {
                const st = docStatus(books, d, t, today);
                return (
                  <button key={d.document_id} className="row" onClick={() => go("doc", { id: d.document_id })}>
                    <div className="grow">
                      <div className="title">{d.doc_number} · {contactName(books, d.contact_id, t)}</div>
                      <div className="meta">{docTypeLabel(d.doc_type, t)} · {fmtDate(d.doc_date, lang)} · <Badge cls={st.cls}>{st.text}</Badge></div>
                    </div>
                    <div className="amt">{fmtRM(d.total_sen)}</div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
      {tab === "customers" && <ContactList books={books} kind="customer" />}
      {tab === "products" && <ProductList books={books} />}
    </div>
  );
}

export function ContactList({ books, kind }: { books: Books; kind: "customer" | "supplier" }) {
  const { t, go } = useApp();
  const list = books.contacts.filter((c) => !c.hidden && (c.kind === kind || c.kind === "both")).sort((a, b) => a.name.localeCompare(b.name));
  const items = openItems(books, kind === "customer" ? "INV" : "BILL", todayMY());
  if (!list.length) return <div className="empty">{kind === "customer" ? t("noCustomers") : t("noDocs")}</div>;
  return (
    <div className="list">
      {list.map((c) => {
        const out = items.filter((i) => i.doc.contact_id === c.contact_id).reduce((a, i) => a + i.outstanding, 0);
        return (
          <button key={c.contact_id} className="row" onClick={() => go("contact", { id: c.contact_id, kind })}>
            <div className="grow"><div className="title">{c.name}</div>{c.phone && <div className="meta">{c.phone}</div>}</div>
            {out > 0 && <div className="amt">{fmtRM(out)}</div>}
          </button>
        );
      })}
    </div>
  );
}

function ProductList({ books }: { books: Books }) {
  const { t, go } = useApp();
  const list = books.products.filter((p) => !p.hidden).sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) return <div className="empty">{t("noProducts")}</div>;
  return (
    <div className="list">
      {list.map((p) => (
        <button key={p.product_id} className="row" onClick={() => go("product", { id: p.product_id })}>
          <div className="grow"><div className="title">{p.name}</div><div className="meta">{p.unit}</div></div>
          <div className="amt">{fmtRM(p.price_sen)}</div>
        </button>
      ))}
    </div>
  );
}

// ---------- New sale (S11) ----------

export function NewDoc({ type: initial, fromId }: { type?: "CS" | "INV" | "DO"; fromId?: string }) {
  const { t, lang, books, store, save, back, go, showToast, role } = useApp();
  const from = books?.documents.find((d) => d.document_id === fromId);
  const [type, setType] = useState<"CS" | "INV" | "DO">(from ? "INV" : initial || "CS");
  const [contactId, setContactId] = useState(from?.contact_id || "");
  const [date, setDate] = useState(todayMY());
  const [lines, setLines] = useState<DraftLine[]>(() =>
    from
      ? books!.docLines.filter((l) => l.document_id === from.document_id).sort((a, b) => a.line_no - b.line_no).map((l) => ({ product_id: l.product_id, description: l.description, qty: l.qty, unit_price_sen: l.unit_price_sen, discount_sen: l.discount_sen, taxable: l.taxable, account_code: l.account_code || "4000" }))
      : [{ description: "", qty: 1, unit_price_sen: 0, account_code: books ? accountsFor(books, "sales")[0]?.code || "4000" : "4000" }],
  );
  const [discount, setDiscount] = useState(0);
  const [money, setMoney] = useState("1000");
  const [terms, setTerms] = useState(books?.settings.payment_terms_days ?? 30);
  const [notes, setNotes] = useState(books?.settings.doc_notes || "");
  const [busy, setBusy] = useState(false);
  const [newC, setNewC] = useState(false);
  const [err, setErr] = useState("");
  if (!books || !store) return null;
  const sstOn = books.company.sst_registered;
  const totals = computeTotals({ lines, discount_sen: discount, doc_type: type, paidInCash: money === "1000" }, books.settings, sstOn);
  const used = books.documents.map((d) => d.doc_number);
  const number = nextDocNumber(prefixFor(type, books.settings), date, store.slot, used);
  const customers = books.contacts.filter((c) => !c.hidden && c.kind !== "supplier").sort((a, b) => a.name.localeCompare(b.name));
  const products = books.products.filter((p) => !p.hidden);
  const setLine = (i: number, p: Partial<DraftLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const contact = books.contacts.find((c) => c.contact_id === contactId);

  const issue = async () => {
    setErr("");
    const clean = lines.filter((l) => l.description.trim() && l.qty > 0);
    if (!clean.length || (type !== "DO" && totals.total <= 0)) return setErr(t("errAmount"));
    if (type === "INV" && !contactId) return setErr(t("errContact"));
    setBusy(true);
    try {
      const meta = { userId: store.userId, source: store.inbox ? `inbox:${store.userId}` : "owner", inbox: store.inbox };
      const r = issueDocument(
        { doc_type: type, doc_date: date, contact_id: contactId, lines: clean, discount_sen: discount, notes, moneyCode: money, paidInCash: money === "1000", due_days: terms, converted_from_id: from?.document_id, language: books.settings.doc_language },
        { settings: books.settings, structure: books.company.structure, sstOn, slot: store.slot, usedNumbers: used, meta, defaultTerms: books.settings.payment_terms_days },
      );
      const pdf = await documentPdf(books, r.document, r.docLines);
      let pdfId = "";
      try {
        pdfId = await store.upload(pdf, `${r.document.doc_number}.pdf`);
      } catch {
        /* the PDF can be made again from the document */
      }
      r.document.pdf_file_id = pdfId;
      await save(r);
      showToast(t("issued", { n: r.document.doc_number }));
      const msg = `${books.company.name} — ${docTypeLabel(type, makeT(books.settings.doc_language))} ${r.document.doc_number} · ${fmtRM(r.document.total_sen)}`;
      await shareFile(pdf, `${r.document.doc_number}.pdf`, msg);
      back();
      setTimeout(() => go("doc", { id: r.document.document_id }), 50);
    } catch (e) {
      console.error(e);
      setErr((e as Error).message === "series_full" ? t("errorGeneric") : t("errStaffSave"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t("addSale")} sub={number ? t("numberPreview", { n: number }) : undefined}>
      {!from && (
        <Seg value={type} onChange={(v) => setType(v as typeof type)} options={[{ v: "CS", label: t("docCS") }, { v: "INV", label: t("docINV") }, { v: "DO", label: t("docDO") }]} />
      )}
      <Field label={t("customer")}>
        <div className="btnrow">
          <select className="input" value={contactId} onChange={(e) => setContactId(e.target.value)} style={{ flex: 1 }}>
            <option value="">{type === "CS" ? t("walkIn") : t("pickContact")}</option>
            {customers.map((c) => <option key={c.contact_id} value={c.contact_id}>{c.name}</option>)}
          </select>
          {role !== "accountant" && <button className="btn secondary small" onClick={() => setNewC(true)}>{t("newContact")}</button>}
        </div>
      </Field>

      <div className="section">{t("items")}</div>
      {lines.map((l, i) => (
        <div className="item" key={i}>
          {products.length > 0 && (
            <select className="input" style={{ marginBottom: 8 }} value={l.product_id || ""} onChange={(e) => {
              const p = products.find((x) => x.product_id === e.target.value);
              if (p) setLine(i, { product_id: p.product_id, description: p.name, unit_price_sen: p.price_sen, taxable: p.taxable, account_code: p.sales_account_code || l.account_code });
              else setLine(i, { product_id: "" });
            }} aria-label={t("pickProduct")}>
              <option value="">{t("pickProduct")}…</option>
              {products.map((p) => <option key={p.product_id} value={p.product_id}>{p.name} · {fmtRM(p.price_sen)}</option>)}
            </select>
          )}
          <input className="input" placeholder={t("productName")} value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
          <div className="r3">
            <input className="input" inputMode="decimal" aria-label={t("qty")} placeholder={t("qty")} value={l.qty || ""} onChange={(e) => setLine(i, { qty: Number(e.target.value.replace(/[^0-9.]/g, "")) || 0 })} />
            <MoneyInput value={l.unit_price_sen} onChange={(v) => setLine(i, { unit_price_sen: v })} label={t("unitPrice")} />
            <div className="spread" style={{ alignItems: "center", justifyContent: "flex-end", fontWeight: 600 }}>{fmtRM(Math.round(l.qty * l.unit_price_sen))}</div>
          </div>
          {accountsFor(books, "sales").length > 1 && (
            <div style={{ marginTop: 8 }}><AccountSelect books={books} value={l.account_code} onChange={(c) => setLine(i, { account_code: c })} options={accountsFor(books, "sales")} label={t("salesCategory")} /></div>
          )}
          {lines.length > 1 && <button className="link" onClick={() => setLines(lines.filter((_, j) => j !== i))}>{t("remove")}</button>}
        </div>
      ))}
      <button className="btn secondary" onClick={() => setLines([...lines, { description: "", qty: 1, unit_price_sen: 0, account_code: lines[lines.length - 1]?.account_code || "4000" }])}>{t("addItem")}</button>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="tot"><span>{t("subtotal")}</span><span>{fmtRM(totals.subtotal)}</span></div>
        {type !== "DO" && (
          <Field label={t("discount")}><MoneyInput value={discount} onChange={setDiscount} /></Field>
        )}
        {totals.tax > 0 && <div className="tot"><span>{t("sst", { rate: books.settings.sst_service_rate_bp / 100 })}</span><span>{fmtRM(totals.tax)}</span></div>}
        {totals.rounding !== 0 && <div className="tot"><span>{t("rounding")}</span><span>{fmtRM(totals.rounding)}</span></div>}
        <div className="tot grand"><span>{t("total")}</span><span>{fmtRM(totals.total)}</span></div>
      </div>

      {type === "CS" && (
        <Field label={t("paidInto")}>
          <select className="input" value={money} onChange={(e) => setMoney(e.target.value)}>
            {moneyAccounts(books).map((a) => <option key={a.code} value={a.code}>{a[lang === "ms" ? "name_ms" : lang === "zh" ? "name_zh" : "name_en"]}</option>)}
          </select>
        </Field>
      )}
      {type === "INV" && (
        <Field label={t("paymentTerms")} hint={`${t("dueDate")}: ${fmtDate(addDays(date, terms), lang)}`}>
          <input className="input" inputMode="numeric" value={terms} onChange={(e) => setTerms(Number(e.target.value.replace(/\D/g, "")) || 0)} />
        </Field>
      )}
      <Field label={t("date")}><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label={t("notes")}><textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>

      {type !== "DO" && totals.total > 0 && (
        <div className="soft" style={{ marginBottom: 12 }}>
          <b>{t("effectPreview")}</b>
          <ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>
            {type === "CS" ? <li>{t("effMoneyIn", { amount: fmtRM(totals.total), account: moneyAccounts(books).find((a) => a.code === money)?.name_en || "" })}</li> : <li>{t("effOwes", { who: contact?.name || "", amount: fmtRM(totals.total) })}</li>}
            <li>{t("effIncome", { amount: fmtRM(totals.subtotal - totals.discount), account: t("sales") })}</li>
            {totals.tax > 0 && <li>{t("effTax", { amount: fmtRM(totals.tax) })}</li>}
          </ul>
        </div>
      )}
      {err && <div className="danger" role="alert" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="footer-actions">
        <button className="btn" disabled={busy || !number} onClick={issue}>{busy ? t("saving") : t("issueShare")}</button>
      </div>
      {newC && <ContactQuick kind="customer" onClose={() => setNewC(false)} onSaved={(c) => { setContactId(c.contact_id); setNewC(false); }} />}
    </Screen>
  );
}

// ---------- PDF for a document ----------

export async function documentPdf(books: Books, d: Document, lines = books.docLines.filter((l) => l.document_id === d.document_id)): Promise<Blob> {
  const lang = d.language || books.settings.doc_language;
  const t = makeT(lang);
  const c = books.company;
  const contact = books.contacts.find((x) => x.contact_id === d.contact_id);
  const titleKey = (`doc${d.doc_type}` as Key);
  const rows: PdfRow[] = [
    { kind: "text", text: c.name, size: 34, bold: true },
    ...(companyAddress(books) ? [{ kind: "text" as const, text: companyAddress(books), muted: true, size: 21 }] : []),
    ...([c.phone, c.email].filter(Boolean).length ? [{ kind: "text" as const, text: [c.phone, c.email].filter(Boolean).join(" · "), muted: true, size: 21 }] : []),
    ...(c.ssm_no ? [{ kind: "text" as const, text: `SSM: ${c.ssm_no}${c.tin ? "  ·  TIN: " + c.tin : ""}`, muted: true, size: 21 }] : []),
    ...(c.sst_registered && c.sst_no ? [{ kind: "text" as const, text: `SST: ${c.sst_no}`, muted: true, size: 21 }] : []),
    { kind: "space", h: 24 },
    { kind: "title", text: t(titleKey).toUpperCase(), right: d.doc_number },
    { kind: "pair", left: `${t("date")}: ${fmtDate(d.doc_date, lang)}`, right: d.due_date ? `${t("dueDate")}: ${fmtDate(d.due_date, lang)}` : "" },
    { kind: "space", h: 10 },
    { kind: "text", text: d.doc_type === "DO" ? t("deliverTo") : t("billTo"), muted: true, size: 21 },
    { kind: "text", text: contact?.name || t("walkIn"), bold: true },
    ...(contact?.address ? [{ kind: "text" as const, text: contact.address, size: 21 }] : []),
    ...(contact?.phone ? [{ kind: "text" as const, text: contact.phone, size: 21 }] : []),
    { kind: "space", h: 20 },
  ];
  if (d.doc_type === "OR") {
    const paid = books.allocations.filter((a) => a.payment_journal_id === d.journal_id);
    rows.push({ kind: "pair", left: t("docOR"), right: fmtRM(d.total_sen), bold: true, size: 28 });
    for (const a of paid) {
      const inv = books.documents.find((x) => x.document_id === a.document_id);
      if (inv) rows.push({ kind: "pair", left: `${inv.doc_number} (${fmtDate(inv.doc_date, lang)})`, right: fmtRM(a.amount_sen), indent: 20 });
    }
  } else {
    const showPrice = d.doc_type !== "DO";
    rows.push({ kind: "table", header: true, cols: [{ text: t("items"), width: 5 }, { text: t("qty"), width: 1.2, align: "right" }, ...(showPrice ? [{ text: t("unitPrice"), width: 2, align: "right" as const }, { text: t("amount"), width: 2, align: "right" as const }] : [])] });
    for (const l of [...lines].sort((a, b) => a.line_no - b.line_no)) {
      rows.push({ kind: "table", cols: [{ text: l.description, width: 5 }, { text: String(l.qty), width: 1.2, align: "right" }, ...(showPrice ? [{ text: fmtRM(l.unit_price_sen).replace("RM ", ""), width: 2, align: "right" as const }, { text: fmtRM(Math.round(l.qty * l.unit_price_sen) - l.discount_sen).replace("RM ", ""), width: 2, align: "right" as const }] : [])] });
    }
    rows.push({ kind: "rule" });
    if (showPrice) {
      rows.push({ kind: "pair", left: t("subtotal"), right: fmtRM(d.subtotal_sen + d.tax_sen * 0) });
      if (d.discount_sen) rows.push({ kind: "pair", left: t("discount"), right: `-${fmtRM(d.discount_sen)}` });
      if (d.tax_sen) rows.push({ kind: "pair", left: t("sst", { rate: (lines[0]?.tax_rate_bp || books.settings.sst_service_rate_bp) / 100 }), right: fmtRM(d.tax_sen) });
      if (d.rounding_sen) rows.push({ kind: "pair", left: t("rounding"), right: fmtRM(d.rounding_sen) });
      rows.push({ kind: "rule", strong: true });
      rows.push({ kind: "pair", left: t("total"), right: fmtRM(d.total_sen), bold: true, size: 30 });
    }
  }
  rows.push({ kind: "space", h: 30 });
  if (d.notes) rows.push({ kind: "text", text: d.notes, size: 21 });
  if (d.doc_type === "INV" && books.settings.bank_details) rows.push({ kind: "text", text: books.settings.bank_details, size: 21 });
  if (d.doc_type === "DO") rows.push({ kind: "space", h: 80 }, { kind: "text", text: `${t("receivedSignature")}: ____________________`, size: 22 });
  return renderPdf(rows, `${c.name} · ${d.doc_number}`);
}

// ---------- Document detail ----------

export function DocDetail({ id }: { id: string }) {
  const { t, lang, books, store, go, save, showToast, role, back } = useApp();
  const [busy, setBusy] = useState(false);
  const d = books?.documents.find((x) => x.document_id === id);
  if (!books || !d || !store) return <Screen title={t("docDetail")}><div className="empty">—</div></Screen>;
  const st = docStatus(books, d, t, todayMY());
  const lines = books.docLines.filter((l) => l.document_id === id).sort((a, b) => a.line_no - b.line_no);
  const voided = st.key === "void";
  const share = async () => {
    setBusy(true);
    try {
      await shareFile(await documentPdf(books, d), `${d.doc_number || "bill"}.pdf`, `${books.company.name} — ${d.doc_number} · ${fmtRM(d.total_sen)}`);
    } finally {
      setBusy(false);
    }
  };
  const voidDoc = async () => {
    const reason = prompt(t("voidReason"));
    if (reason === null) return;
    const meta = { userId: store.userId, source: store.inbox ? `inbox:${store.userId}` : "owner", inbox: store.inbox };
    const j = books.journals.find((x) => x.journal_id === d.journal_id);
    if (j) await save(buildReversal(j, books.lines, todayMY(), reason, meta));
    else await save({ journals: [], lines: [], documents: [], docLines: [], allocations: [], log: [{ log_id: ulid(), at: nowISO(), user_id: store.userId, action: "void_document", entity: "document", entity_id: d.document_id, details: JSON.stringify({ reason }) }] });
    showToast(t("voided"));
    back();
  };
  const payments = books.allocations.filter((a) => a.document_id === id && !voidedIds(books.journals).has(a.payment_journal_id));
  return (
    <Screen title={d.doc_number || d.supplier_ref || docTypeLabel(d.doc_type, t)} sub={`${docTypeLabel(d.doc_type, t)} · ${fmtDate(d.doc_date, lang)}`}>
      <div className="card">
        <div className="spread"><span>{contactName(books, d.contact_id, t)}</span><Badge cls={st.cls}>{st.text}</Badge></div>
        <div className="big" style={{ marginTop: 6 }}>{fmtRM(d.total_sen)}</div>
        {st.outstanding > 0 && <div className="muted">{t("outstanding", { amount: fmtRM(st.outstanding) })}</div>}
        {d.due_date && <div className="muted small">{t("dueDate")}: {fmtDate(d.due_date, lang)}</div>}
      </div>
      {lines.length > 0 && (
        <div className="list">
          {lines.map((l) => (
            <div className="row" key={l.line_id}>
              <div className="grow"><div className="title">{l.description}</div><div className="meta">{l.qty} × {fmtRM(l.unit_price_sen)}</div></div>
              <div className="amt">{fmtRM(l.amount_sen)}</div>
            </div>
          ))}
        </div>
      )}
      {payments.length > 0 && (
        <div className="card">
          <h3>{t("statusPaid")}</h3>
          {payments.map((p) => {
            const j = books.journals.find((x) => x.journal_id === p.payment_journal_id);
            return <div className="spread small" key={p.allocation_id}><span>{j ? fmtDate(j.date, lang) : ""}</span><span>{fmtRM(p.amount_sen)}</span></div>;
          })}
        </div>
      )}
      <div className="stack">
        {d.doc_type !== "BILL" && <button className="btn" disabled={busy} onClick={share}>{t("sharePdf")}</button>}
        {!voided && st.outstanding > 0 && role !== "accountant" && (d.doc_type === "INV" ? (
          <button className="btn secondary" onClick={() => go("form", { prefill: { type: "E03", contactId: d.contact_id, amountSen: st.outstanding, documentId: d.document_id, description: `${t("docOR")} ${d.doc_number}` } })}>{t("recordPayment")}</button>
        ) : role === "owner" ? (
          <button className="btn secondary" onClick={() => go("form", { prefill: { type: "E08", contactId: d.contact_id, amountSen: st.outstanding, documentId: d.document_id } })}>{t("recordPayment")}</button>
        ) : null)}
        {!voided && d.doc_type === "DO" && st.key !== "invoiced" && role !== "accountant" && <button className="btn secondary" onClick={() => go("newdoc", { fromId: d.document_id })}>{t("convertToInvoice")}</button>}
        {!voided && role === "owner" && <button className="btn danger" onClick={voidDoc}>{t("void")}</button>}
        {d.journal_id && <button className="btn ghost" onClick={() => go("entry", { id: d.journal_id })}>{t("journalLines")}</button>}
      </div>
    </Screen>
  );
}

// ---------- Contact & product editors ----------

export function ContactEdit({ id, kind = "customer" }: { id?: string; kind?: "customer" | "supplier" }) {
  const { t, lang, books, upsert, back, store, showToast, go, role } = useApp();
  const existing = books?.contacts.find((c) => c.contact_id === id);
  const [c, setC] = useState<Contact>(() => existing || {
    contact_id: ulid(), kind, name: "", phone: "", email: "", address: "", tin: "", id_or_brn: "", sst_no: "",
    payment_terms_days: "", default_account_code: "", hidden: false, created_by: store?.userId || "", created_at: nowISO(), updated_by: "", updated_at: "",
  });
  const statement = useMemo(() => {
    if (!books || !existing) return [];
    return books.documents.filter((d) => d.contact_id === existing.contact_id).sort((a, b) => b.doc_date.localeCompare(a.doc_date));
  }, [books, existing]);
  if (!books) return null;
  const set = (p: Partial<Contact>) => setC({ ...c, ...p });
  const readOnly = role === "accountant";
  const saveIt = async () => {
    if (!c.name.trim()) return;
    await upsert("contacts", { ...c, name: c.name.trim(), updated_by: store?.userId || "", updated_at: nowISO() });
    showToast(t("saved"));
    back();
  };
  return (
    <Screen title={existing ? c.name : c.kind === "supplier" ? t("newSupplier") : t("newCustomer")}>
      <Field label={t("name")}><input className="input" value={c.name} readOnly={readOnly} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label={t("phone")}><input className="input" inputMode="tel" value={c.phone} readOnly={readOnly} onChange={(e) => set({ phone: e.target.value })} /></Field>
      <Field label={t("email")}><input className="input" type="email" value={c.email} readOnly={readOnly} onChange={(e) => set({ email: e.target.value })} /></Field>
      <Field label={t("address")}><textarea className="input" value={c.address} readOnly={readOnly} onChange={(e) => set({ address: e.target.value })} /></Field>
      {books.company.einvoice_enabled && (
        <>
          <Field label={t("tin")}><input className="input" value={c.tin} onChange={(e) => set({ tin: e.target.value })} /></Field>
          <Field label="MyKad / BRN"><input className="input" value={c.id_or_brn} onChange={(e) => set({ id_or_brn: e.target.value })} /></Field>
        </>
      )}
      {c.kind !== "customer" && (
        <Field label={t("category")}>
          <AccountSelect books={books} value={c.default_account_code} onChange={(v) => set({ default_account_code: v })} options={accountsFor(books, "costexp")} />
        </Field>
      )}
      {!readOnly && <button className="btn" onClick={saveIt} disabled={!c.name.trim()}>{t("save")}</button>}
      {statement.length > 0 && (
        <>
          <div className="section">{t("statement")}</div>
          <div className="list">
            {statement.map((d) => {
              const st = docStatus(books, d, t, todayMY());
              return (
                <button key={d.document_id} className="row" onClick={() => go("doc", { id: d.document_id })}>
                  <div className="grow"><div className="title">{d.doc_number || d.supplier_ref || docTypeLabel(d.doc_type, t)}</div><div className="meta">{fmtDate(d.doc_date, lang)} · <Badge cls={st.cls}>{st.text}</Badge></div></div>
                  <div className="amt">{fmtRM(d.total_sen)}</div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </Screen>
  );
}

export function ProductEdit({ id }: { id?: string }) {
  const { t, books, upsert, back, store, showToast } = useApp();
  const existing = books?.products.find((p) => p.product_id === id);
  const [p, setP] = useState<Product>(() => existing || {
    product_id: ulid(), name: "", unit: "pcs", price_sen: 0, taxable: true, sales_account_code: books ? accountsFor(books, "sales")[0]?.code || "4000" : "4000",
    hidden: false, created_by: store?.userId || "", created_at: nowISO(), updated_by: "", updated_at: "",
  });
  if (!books) return null;
  const set = (x: Partial<Product>) => setP({ ...p, ...x });
  return (
    <Screen title={existing ? p.name : t("products")}>
      <Field label={t("productName")}><input className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div className="grid2">
        <Field label={t("price")}><MoneyInput value={p.price_sen} onChange={(v) => set({ price_sen: v })} /></Field>
        <Field label={t("unit")}><input className="input" value={p.unit} onChange={(e) => set({ unit: e.target.value })} /></Field>
      </div>
      <Field label={t("salesCategory")}><AccountSelect books={books} value={p.sales_account_code} onChange={(v) => set({ sales_account_code: v })} options={accountsFor(books, "sales")} /></Field>
      {books.company.sst_registered && <Toggle label={t("taxable")} on={p.taxable} onChange={(v) => set({ taxable: v })} />}
      <div className="stack">
        <button className="btn" disabled={!p.name.trim()} onClick={async () => { await upsert("products", { ...p, updated_by: store?.userId || "", updated_at: nowISO() }); showToast(t("saved")); back(); }}>{t("save")}</button>
        {existing && <button className="btn danger" onClick={async () => { await upsert("products", { ...p, hidden: true }); back(); }}>{t("hide")}</button>}
      </div>
    </Screen>
  );
}

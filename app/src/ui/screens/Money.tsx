import { useEffect, useMemo, useState } from "react";
import { useApp } from "../../state/app";
import { Badge, Chips, Field, Screen } from "../components";
import { balances } from "../../domain/reports";
import { fmtDate, fmtRM, todayMY, addDays } from "../../lib/util";
import { accLabel, badgeFor, contactName, entryLabel, isPending, journalAmount, journalCategory, linesByJournal, moneyAccounts, userName } from "../helpers";
import { buildReversal, profitEffect, voidedIds } from "../../domain/journal";
import { classOf } from "../../domain/coa";
import type { Books, Journal, JournalLine } from "../../domain/types";
import type { T } from "../../lib/i18n";

type Filter = "all" | "sales" | "costs" | "owner" | "check";

export function Money() {
  const { t, lang, books, go } = useApp();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(60);
  const today = todayMY();
  const view = useMemo(() => {
    if (!books) return null;
    const bal = balances(books, today);
    const voided = voidedIds(books.journals);
    const byJ = linesByJournal(books);
    const query = q.trim().toLowerCase();
    const list = books.journals
      .filter((j) => {
        const e = profitEffect(j.entry_type);
        if (filter === "sales" && e !== "income" && j.entry_type !== "E03") return false;
        if (filter === "costs" && e !== "cost" && j.entry_type !== "E08" && j.entry_type !== "E09") return false;
        if (filter === "owner" && !["E10", "E11", "E12"].includes(j.entry_type)) return false;
        if (filter === "check" && !isPending(j) && !(byJ.get(j.journal_id) || []).some((l) => l.account_code === "6999")) return false;
        if (query) {
          const hay = `${j.description} ${contactName(books, j.contact_id, t)} ${entryLabel(j.entry_type, t, false)}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at));
    return { bal, voided, byJ, list };
  }, [books, filter, q, today, t]);
  if (!books || !view) return null;
  const sdn = books.company.structure === "sdn";
  const groups: { date: string; items: Journal[] }[] = [];
  for (const j of view.list.slice(0, limit)) {
    const g = groups[groups.length - 1];
    if (g && g.date === j.date) g.items.push(j);
    else groups.push({ date: j.date, items: [j] });
  }
  const dayLabel = (d: string) => (d === today ? t("today") : d === addDays(today, -1) ? t("yesterday") : fmtDate(d, lang));

  return (
    <div className="page">
      <div className="top"><h1>{t("moneyTitle")}</h1></div>
      <div className="list">
        {moneyAccounts(books).map((a) => (
          <button key={a.code} className="row" onClick={() => go("ledger", { code: a.code })}>
            <span className="grow">{accLabel(books, a.code, lang)}</span>
            <span className={(view.bal.get(a.code) || 0) < 0 ? "amt neg" : "amt"}>{fmtRM(view.bal.get(a.code) || 0)}</span>
          </button>
        ))}
      </div>
      <input className="input" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} aria-label={t("search")} />
      <Chips<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { v: "all", label: t("filterAll") },
          { v: "sales", label: t("filterSales") },
          { v: "costs", label: t("filterCosts") },
          { v: "owner", label: t("filterOwner") },
          { v: "check", label: t("filterCheck") },
        ]}
      />
      {groups.length === 0 && <div className="empty">{t("noEntries")}</div>}
      {groups.map((g) => (
        <div key={g.date}>
          <div className="daylabel">{dayLabel(g.date)}</div>
          <div className="list">
            {g.items.map((j) => (
              <EntryRow key={j.journal_id} j={j} lines={view.byJ.get(j.journal_id) || []} voided={view.voided.has(j.journal_id)} books={books} sdn={sdn} />
            ))}
          </div>
        </div>
      ))}
      {view.list.length > limit && <button className="btn secondary" onClick={() => setLimit(limit + 100)}>{t("seeAll")}</button>}
    </div>
  );
}

function EntryRow({ j, lines, voided, books, sdn }: { j: Journal; lines: JournalLine[]; voided: boolean; books: Books; sdn: boolean }) {
  const { t, lang, go } = useApp();
  const amt = journalAmount(lines);
  const b = badgeFor(j.entry_type, t);
  const cat = journalCategory(lines);
  const isVoid = voided || Boolean(j.reverses_journal_id);
  return (
    <button className="row" onClick={() => go("entry", { id: j.journal_id })} style={isVoid ? { opacity: 0.55 } : undefined}>
      <div className="grow">
        <div className="title">{j.description || entryLabel(j.entry_type, t, sdn)}</div>
        <div className="meta">
          {cat && <>{accLabel(books, cat, lang)} · </>}
          {isVoid ? <Badge cls="b-danger">{t("voided")}</Badge> : <Badge cls={b.cls}>{b.text}</Badge>} {isPending(j) && <Badge cls="b-info">{t("notLocked")}</Badge>}
        </div>
      </div>
      <div className={amt.money ? (amt.sen > 0 ? "amt pos" : "amt") : "amt muted"}>
        {amt.money && amt.sen > 0 ? "+" : ""}
        {fmtRM(amt.sen)}
      </div>
    </button>
  );
}

/** Plain-language effect lines (UX U4). Used for previews and entry details. */
export function effectLines(books: Books, lines: { account_code: string; debit_sen: number; credit_sen: number; contact_id?: string }[], t: T, lang: string): string[] {
  const out: string[] = [];
  const sdn = books.company.structure === "sdn";
  let profit = false;
  for (const l of lines) {
    const amount = fmtRM(l.debit_sen || l.credit_sen);
    const account = accLabel(books, l.account_code, lang as never);
    const who = l.contact_id ? contactName(books, l.contact_id, t) : "";
    const c = classOf(l.account_code);
    const code = l.account_code;
    if (code >= "1000" && code <= "1099") out.push(l.debit_sen ? t("effMoneyIn", { amount, account }) : t("effMoneyOut", { amount, account }));
    else if (code === "1100") out.push(l.debit_sen ? t("effOwes", { who, amount }) : t("effPaidOff", { who, amount }));
    else if (code === "2000") out.push(l.credit_sen ? t("effOweSupplier", { who, amount }) : t("effPaidSupplier", { who, amount }));
    else if (code === "2100") out.push(l.credit_sen ? t("effTax", { amount }) : t("effMoneyOut", { amount, account }));
    else if (code === "2500") out.push(l.credit_sen ? t("effLoanIn", { amount }) : t("effLoanOut", { amount }));
    else if (code === "2200") out.push(l.credit_sen ? t("effDirectorIn", { amount }) : t("effOwnerOut", { amount }));
    else if (code === "3000") out.push(l.credit_sen ? (sdn ? t("effOwnerIn", { amount }) : t("effOwnerIn", { amount })) : t("effOwnerOut", { amount }));
    else if (code === "3100") out.push(t("effOwnerOut", { amount }));
    else if (c === "revenue") {
      profit = true;
      out.push(l.credit_sen ? t("effIncome", { amount, account }) : t("effCost", { amount, account }));
    } else if (c === "cost" || c === "expense") {
      profit = true;
      out.push(l.debit_sen ? t("effCost", { amount, account }) : t("effIncome", { amount, account }));
    } else if (c === "asset") out.push(t("effAsset", { amount, account }));
  }
  if (!profit && out.length) out.push(t("effProfitUnchanged"));
  return out;
}

export function EntryDetail({ id }: { id: string }) {
  const { t, lang, books, store, save, back, showToast, prefs, role, go, refresh } = useApp();
  const [reason, setReason] = useState("");
  const [askVoid, setAskVoid] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const j = books?.journals.find((x) => x.journal_id === id);
  useEffect(() => {
    if (!j?.attachment_ids || !store) return;
    let url: string | null = null;
    store.attachmentUrl(j.attachment_ids.split(",")[0]).then((u) => {
      url = u;
      setPhoto(u);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [j?.attachment_ids, store]);
  if (!books || !j) return <Screen title={t("entryDetail")}><div className="empty">—</div></Screen>;
  const lines = books.lines.filter((l) => l.journal_id === id).sort((a, b) => a.line_no - b.line_no);
  const voided = voidedIds(books.journals).has(id);
  const sdn = books.company.structure === "sdn";
  const doc = books.documents.find((d) => d.journal_id === id || d.document_id === j.document_id);
  const b = badgeFor(j.entry_type, t);
  const canVoid = role === "owner" && !voided && !j.reverses_journal_id;
  const canWithdraw = role === "staff" && j.status === "pending";

  const doVoid = async () => {
    const batch = buildReversal(j, books.lines, todayMY(), reason, { userId: store!.userId, source: store!.inbox ? `inbox:${store!.userId}` : "owner", inbox: store!.inbox });
    await save(batch);
    showToast(t("voided"));
    back();
  };
  const withdraw = async () => {
    if (!confirm(t("withdrawConfirm"))) return;
    await store!.updateInboxStatus?.(store!.userId, { journalIds: [j.journal_id], documentIds: doc ? [doc.document_id] : [], status: "rejected", reason: "Withdrawn" });
    await refresh(true);
    back();
  };
  return (
    <Screen title={j.description || entryLabel(j.entry_type, t, sdn)} sub={fmtDate(j.date, lang)}>
      <div className="card">
        <div className="spread">
          <Badge cls={voided ? "b-danger" : b.cls}>{voided ? t("voided") : b.text}</Badge>
          {isPending(j) && <Badge cls="b-info">{t("notLocked")}</Badge>}
        </div>
        <div className="mid" style={{ marginTop: 8 }}>{fmtRM(journalAmount(lines).sen)}</div>
        <div className="muted small">{entryLabel(j.entry_type, t, sdn)} · {t(`${j.entry_type}t` as never)}</div>
        {j.contact_id && <div style={{ marginTop: 6 }}>{contactName(books, j.contact_id, t)}</div>}
        {userName(books, j.created_by) && <div className="muted small">{t("createdBy", { name: userName(books, j.created_by) })}</div>}
      </div>
      <div className="soft" style={{ marginBottom: 12 }}>
        <b>{t("effectTitle")}</b>
        <ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>
          {effectLines(books, lines, t, lang).map((s, i) => <li key={i}>{s}</li>)}
        </ul>
      </div>
      {doc && (
        <button className="row card" style={{ border: 0 }} onClick={() => go("doc", { id: doc.document_id })}>
          <span className="grow">{doc.doc_number || doc.supplier_ref || t("docBILL")}</span>
          <span className="amt">{fmtRM(doc.total_sen)}</span>
        </button>
      )}
      {photo && (
        <div className="card">
          <h3>{t("attachment")}</h3>
          {/\.pdf$|application\/pdf/.test(photo) ? <a href={photo} target="_blank" rel="noreferrer">{t("viewAttachment")}</a> : <img className="photo" src={photo} alt={t("attachment")} />}
        </div>
      )}
      {(prefs.advanced || role !== "staff") && (
        <div className="card">
          <h3>{t("journalLines")}</h3>
          <table className="lines-table">
            <thead><tr><th>{t("account")}</th><th className="r">{t("debit")}</th><th className="r">{t("credit")}</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.line_id}>
                  <td><span className="muted">{l.account_code}</span> {accLabel(books, l.account_code, lang)}</td>
                  <td className="r">{l.debit_sen ? fmtRM(l.debit_sen).replace("RM ", "") : ""}</td>
                  <td className="r">{l.credit_sen ? fmtRM(l.credit_sen).replace("RM ", "") : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canVoid && !askVoid && <button className="btn danger" onClick={() => setAskVoid(true)}>{t("void")}</button>}
      {canVoid && askVoid && (
        <div className="card">
          <p>{t("voidConfirm")}</p>
          <Field label={t("voidReason")}><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <div className="btnrow">
            <button className="btn secondary" onClick={() => setAskVoid(false)}>{t("cancel")}</button>
            <button className="btn" onClick={doVoid}>{t("void")}</button>
          </div>
        </div>
      )}
      {canWithdraw && <button className="btn danger" onClick={withdraw}>{t("withdraw")}</button>}
    </Screen>
  );
}

// S2 — five questions, one per screen (UX F1), then "Create my books".
import { useState } from "react";
import { useApp } from "../../state/app";
import { Field, MoneyInput, Spinner } from "../components";
import { IBack } from "../icons";
import { defaultCompany, defaultSettings } from "../../data/defaults";
import { templateAccounts } from "../../domain/coa";
import { buildJournal } from "../../domain/journal";
import type { Books, Structure, Template } from "../../domain/types";
import { todayMY, cls } from "../../lib/util";
import { createCompanyFiles } from "../../data/googleSetup";
import { GoogleStore, saveSession } from "../../data/googleStore";
import { savedProfile } from "../../platform/google";

export function Setup() {
  const { t, lang, finishSetup, showToast, setPhase, profile } = useApp();
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [template, setTemplate] = useState<Template>("fnb");
  const [structure, setStructure] = useState<Structure>("sole");
  const [isNew, setIsNew] = useState(true);
  const [start, setStart] = useState(todayMY());
  const [cash, setCash] = useState(0);
  const [bank, setBank] = useState(0);
  const [capital, setCapital] = useState(0);
  const [busy, setBusy] = useState(false);
  const total = 5;

  const create = async () => {
    setBusy(true);
    try {
      const p = profile || (await savedProfile());
      if (!p) throw new Error("no profile");
      const company = { ...defaultCompany(), name: name.trim(), template, structure, start_date: start, fy_start_month: 1, email: p.email };
      const settings = defaultSettings(template, lang);
      const accounts = templateAccounts(template, structure);
      const session = await createCompanyFiles(p, { company, settings, accounts, lang });
      await saveSession(session);
      const store = new GoogleStore(session);
      await store.refresh(true);
      // Opening balances (E00, ACCOUNTING_DESIGN §4.3)
      const total = cash + bank;
      if (total > 0) {
        const legs = [
          ...(cash ? [{ code: "1000", dr: cash, cr: 0 }] : []),
          ...(bank ? [{ code: "1010", dr: bank, cr: 0 }] : []),
        ];
        if (!isNew) legs.push({ code: "3950", dr: 0, cr: total });
        else if (structure === "sole") legs.push({ code: "3000", dr: 0, cr: total });
        else {
          const cap = Math.min(capital, total);
          if (cap) legs.push({ code: "3000", dr: 0, cr: cap });
          if (total - cap) legs.push({ code: "2200", dr: 0, cr: total - cap });
        }
        const j = buildJournal({ type: "E00", date: start, description: isNew ? "Starting the business" : "Opening balances", amountSen: 0, manual: legs }, structure, { userId: session.userId, source: "owner" });
        await store.append(j);
      }
      const books = (await store.load()) as Books;
      showToast(t("setupDone"));
      await finishSetup(store, books);
    } catch (e) {
      console.error(e);
      showToast(t("errorGeneric"));
      setBusy(false);
    }
  };

  if (busy) return <div className="page plain"><Spinner text={t("creatingBooks")} /></div>;

  const canNext = step !== 1 || name.trim().length > 1;
  return (
    <div className="page plain">
      <div className="top">
        <button className="iconbtn" aria-label={t("back")} onClick={() => (step > 1 ? setStep(step - 1) : setPhase("welcome"))}>
          <IBack />
        </button>
        <div className="sub">{t("setupStep", { n: step, total })}</div>
      </div>
      <div className="progress"><i style={{ width: `${(step / total) * 100}%` }} /></div>

      {step === 1 && (
        <>
          <h1 style={{ marginBottom: 16 }}>{t("qName")}</h1>
          <Field label={t("name")} hint={t("qNameHint")}>
            <input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Aisyah Bakes" />
          </Field>
        </>
      )}
      {step === 2 && (
        <>
          <h1 style={{ marginBottom: 16 }}>{t("qKind")}</h1>
          <Choice on={template === "fnb"} onClick={() => setTemplate("fnb")} title={t("kindFnb")} hint={t("kindFnbHint")} icon="🍜" />
          <Choice on={template === "home"} onClick={() => setTemplate("home")} title={t("kindHome")} hint={t("kindHomeHint")} icon="🏠" />
        </>
      )}
      {step === 3 && (
        <>
          <h1 style={{ marginBottom: 16 }}>{t("qStructure")}</h1>
          <Choice on={structure === "sole"} onClick={() => setStructure("sole")} title={t("structSole")} hint={t("structSoleHint")} icon="👤" />
          <Choice on={structure === "sdn"} onClick={() => setStructure("sdn")} title={t("structSdn")} hint={t("structSdnHint")} icon="🏢" />
        </>
      )}
      {step === 4 && (
        <>
          <h1 style={{ marginBottom: 16 }}>{t("qStart")}</h1>
          <Choice on={isNew} onClick={() => { setIsNew(true); setStart(todayMY()); }} title={t("startNew")} icon="🌱" />
          <Choice on={!isNew} onClick={() => setIsNew(false)} title={t("startExisting")} icon="📒" />
          <Field label={t("startDate")}>
            <input className="input" type="date" value={start} max={todayMY()} onChange={(e) => setStart(e.target.value)} />
          </Field>
        </>
      )}
      {step === 5 && (
        <>
          <h1 style={{ marginBottom: 8 }}>{t("qMoney")}</h1>
          <p className="muted">{isNew ? t("qMoneyHintNew") : t("qMoneyHintExisting")}</p>
          <Field label={t("cashInHand")}><MoneyInput value={cash} onChange={setCash} /></Field>
          <Field label={t("bankBalance")}><MoneyInput value={bank} onChange={setBank} /></Field>
          {isNew && structure === "sdn" && (
            <Field label={t("shareCapital")}><MoneyInput value={capital} onChange={setCapital} /></Field>
          )}
          {!isNew && <div className="attn small">{t("attnOpening")}</div>}
        </>
      )}

      <div className="footer-actions">
        {step < total ? (
          <button className="btn" disabled={!canNext} onClick={() => setStep(step + 1)}>{t("next")}</button>
        ) : (
          <button className="btn" onClick={create}>{t("createBooks")}</button>
        )}
      </div>
    </div>
  );
}

/** Demo → real books: same questions; used when the person taps "Start my real books". */
export function Choice({ on, onClick, title, hint, icon }: { on: boolean; onClick: () => void; title: string; hint?: string; icon?: string }) {
  return (
    <button className={cls("choice", on && "on")} onClick={onClick} aria-pressed={on}>
      {icon && <span className="ico" style={{ fontSize: 24 }} aria-hidden="true">{icon}</span>}
      <span>
        <div className="t">{title}</div>
        {hint && <div className="h">{hint}</div>}
      </span>
    </button>
  );
}


import { useState } from "react";
import { useApp } from "./state/app";
import { Spinner, TabBar } from "./ui/components";
import { Welcome } from "./ui/screens/Welcome";
import { Setup } from "./ui/screens/Setup";
import { Join } from "./ui/screens/Join";
import { PinLock } from "./ui/screens/Pin";
import { Home, StaffHome } from "./ui/screens/Home";
import { Money, EntryDetail } from "./ui/screens/Money";
import { AddMenu, EntryTypes } from "./ui/screens/Add";
import { EntryForm, ScanFlow, type FormPrefill } from "./ui/screens/EntryForm";
import { Sales, NewDoc, DocDetail, ContactEdit, ProductEdit } from "./ui/screens/Sales";
import { Reports, Ledger, Aging } from "./ui/screens/Reports";
import { More, Suppliers, BusinessDetails, TaxSettings, DocSettings, Categories, Staff, Scanning, PinScreen, Glossary } from "./ui/screens/More";
import type { Route } from "./state/app";
import type { EntryType } from "./domain/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
function RouteView({ r }: { r: Route }) {
  const p = (r.params || {}) as any;
  switch (r.name) {
    case "entry": return <EntryDetail id={p.id} />;
    case "form": return <EntryForm prefill={(p.prefill as FormPrefill) || { type: p.type as EntryType }} />;
    case "scan": return <ScanFlow upload={p.upload} />;
    case "types": return <EntryTypes />;
    case "newdoc": return <NewDoc type={p.type} fromId={p.fromId} />;
    case "doc": return <DocDetail id={p.id} />;
    case "contact": return <ContactEdit id={p.id} kind={p.kind} />;
    case "product": return <ProductEdit id={p.id} />;
    case "ledger": return <Ledger code={p.code} from={p.from} to={p.to} />;
    case "aging": return <Aging kind={p.kind} />;
    case "suppliers": return <Suppliers />;
    case "business": return <BusinessDetails />;
    case "tax": return <TaxSettings />;
    case "docsettings": return <DocSettings />;
    case "categories": return <Categories />;
    case "staff": return <Staff />;
    case "scanning": return <Scanning />;
    case "pin": return <PinScreen />;
    case "glossary": return <Glossary />;
    default: return null;
  }
}

export function App() {
  const { phase, tab, stack, role, toast, t, offline, pendingOutbox, needsReconnect, reconnect, isDemo } = useApp();
  const [adding, setAdding] = useState(false);
  if (phase === "loading") return <div className="center"><Spinner text={t("loading")} /></div>;
  if (phase === "welcome") return <Welcome />;
  if (phase === "setup") return <Setup />;
  if (phase === "join") return <Join />;
  if (phase === "locked") return <PinLock />;
  const top = stack[stack.length - 1];
  return (
    <div className="app">
      {(offline || pendingOutbox > 0) && <div className="banner warn">{offline ? t("offlineBanner") : t("pendingBanner", { n: pendingOutbox })}</div>}
      {needsReconnect && !isDemo && <button className="banner warn" onClick={reconnect}>{t("reconnectBanner")}</button>}
      <main hidden={Boolean(top)}>
        {tab === "home" && (role === "staff" ? <StaffHome /> : <Home />)}
        {tab === "money" && <Money />}
        {tab === "sales" && <Sales />}
        {tab === "reports" && <Reports />}
        {tab === "more" && <More />}
      </main>
      {top && <div className="route" key={stack.length}><RouteView r={top} /></div>}
      {!top && <TabBar onAdd={() => setAdding(true)} />}
      {adding && <AddMenu onClose={() => setAdding(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

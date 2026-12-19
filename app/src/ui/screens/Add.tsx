import { useApp } from "../../state/app";
import { Badge, Screen, Sheet } from "../components";
import { badgeFor, entryLabel } from "../helpers";
import type { EntryType } from "../../domain/types";
import type { Key } from "../../locales/en";

/** S8 — the + menu. Scan is the biggest option (UQ3). */
export function AddMenu({ onClose }: { onClose: () => void }) {
  const { t, go, role } = useApp();
  const pick = (name: string, params?: Record<string, unknown>) => {
    onClose();
    go(name, params);
  };
  return (
    <Sheet title={t("addTitle")} onClose={onClose}>
      <button className="choice big" onClick={() => pick("scan")}>
        <span className="ico" aria-hidden="true">📷</span>
        <span><div className="t">{t("addScan")}</div><div className="h">{t("addScanHint")}</div></span>
      </button>
      <button className="choice" onClick={() => pick("newdoc", { type: "CS" })}>
        <span className="ico" aria-hidden="true">🧾</span>
        <span><div className="t">{t("addSale")}</div><div className="h">{t("addSaleHint")}</div></span>
      </button>
      {role === "owner" && (
        <button className="choice" onClick={() => pick("form", { type: "E06" })}>
          <span className="ico" aria-hidden="true">💳</span>
          <span><div className="t">{t("addExpense")}</div><div className="h">{t("addExpenseHint")}</div></span>
        </button>
      )}
      <button className="choice" onClick={() => pick("scan", { upload: true })}>
        <span className="ico" aria-hidden="true">📎</span>
        <span><div className="t">{t("addUpload")}</div><div className="h">{t("addUploadHint")}</div></span>
      </button>
      {role === "owner" ? (
        <button className="choice" onClick={() => pick("types")}>
          <span className="ico" aria-hidden="true">⋯</span>
          <span><div className="t">{t("addOther")}</div><div className="h">{t("addOtherHint")}</div></span>
        </button>
      ) : (
        <button className="choice" onClick={() => pick("form", { type: "E03" })}>
          <span className="ico" aria-hidden="true">💵</span>
          <span><div className="t">{t("addCustomerPaid")}</div></span>
        </button>
      )}
    </Sheet>
  );
}

/** S10 — every entry type, grouped, in plain words. */
export function EntryTypes() {
  const { t, go, books, prefs } = useApp();
  const sdn = books?.company.structure === "sdn";
  const sst = books?.company.sst_registered;
  const groups: { title: Key; types: EntryType[] }[] = [
    { title: "groupSales", types: ["E01", "E02", "E03", "E04"] },
    { title: "groupBuying", types: ["E05", "E06", "E07", "E08", "E09", ...(sst ? (["E17"] as EntryType[]) : [])] },
    { title: sdn ? "groupDirector" : "groupOwner", types: ["E10", "E11", "E12"] },
    { title: "groupLoans", types: ["E13", "E14", "E15"] },
    ...(prefs.advanced ? [{ title: "groupAdvanced" as Key, types: ["E16"] as EntryType[] }] : []),
  ];
  return (
    <Screen title={t("addTitle")}>
      {groups.map((g) => (
        <div key={g.title}>
          <div className="section">{t(g.title)}</div>
          <div className="list">
            {g.types.map((type) => {
              const b = badgeFor(type, t);
              return (
                <button key={type} className="row" onClick={() => (type === "E02" ? go("newdoc", { type: "INV" }) : go("form", { type }))}>
                  <div className="grow">
                    <div className="title">{entryLabel(type, t, sdn)}</div>
                    <div className="meta">{t(`${type}t` as Key)}</div>
                  </div>
                  <Badge cls={b.cls}>{b.text}</Badge>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </Screen>
  );
}

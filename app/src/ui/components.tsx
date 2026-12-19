import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useApp, type Tab } from "../state/app";
import { IBack, IChart, IClose, IHome, IMore, IPlus, IReceipt, IWallet } from "./icons";
import { cls, fmtDate, fmtRM, toSen } from "../lib/util";
import type { Books } from "../domain/types";
import { accName } from "./helpers";

export function TabBar({ onAdd }: { onAdd: () => void }) {
  const { tab, setTab, t, role } = useApp();
  const tabs: { id: Tab; label: string; Icon: typeof IHome }[] =
    role === "staff"
      ? [
          { id: "home", label: t("tabHome"), Icon: IHome },
          { id: "sales", label: t("tabMySales"), Icon: IReceipt },
          { id: "more", label: t("tabMore"), Icon: IMore },
        ]
      : [
          { id: "home", label: t("tabHome"), Icon: IHome },
          { id: "money", label: t("tabMoney"), Icon: IWallet },
          { id: "sales", label: t("tabSales"), Icon: IReceipt },
          { id: "reports", label: t("tabReports"), Icon: IChart },
          { id: "more", label: t("tabMore"), Icon: IMore },
        ];
  return (
    <div className="tabbar">
      <nav aria-label="Main">
        {tabs.map(({ id, label, Icon }) => (
          <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <Icon filled={tab === id} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {role !== "accountant" && (
        <button className="plus" onClick={onAdd} aria-label={t("addSomething")}>
          <IPlus size={30} />
        </button>
      )}
    </div>
  );
}

export function Screen({ title, children, onClose, right, sub }: { title: string; children: ReactNode; onClose?: () => void; right?: ReactNode; sub?: string }) {
  const { back, t } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, []);
  return (
    <div className="screen" ref={ref} role="dialog" aria-label={title}>
      <div className="inner">
        <div className="top">
          <button className="iconbtn" onClick={onClose || back} aria-label={t("back")}>
            <IBack />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 21 }}>{title}</h1>
            {sub && <div className="sub">{sub}</div>}
          </div>
          {right}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ReactNode }) {
  const { t } = useApp();
  return (
    <div className="sheetbg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="grab" />
        {title && (
          <div className="spread" style={{ marginBottom: 12 }}>
            <h2>{title}</h2>
            <button className="iconbtn" onClick={onClose} aria-label={t("close")}>
              <IClose />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function MoneyInput({ value, onChange, check, autoFocus, label }: { value: number; onChange: (sen: number) => void; check?: boolean; autoFocus?: boolean; label?: string }) {
  const [text, setText] = useState(value ? (value / 100).toFixed(2) : "");
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      setText(value ? (value / 100).toFixed(2) : "");
      last.current = value;
    }
  }, [value]);
  return (
    <div className="money-in">
      <b>RM</b>
      <input
        className={cls("input", check && "check")}
        inputMode="decimal"
        placeholder="0.00"
        value={text}
        aria-label={label}
        autoFocus={autoFocus}
        onChange={(e) => {
          const v = e.target.value.replace(/[^0-9.]/g, "");
          setText(v);
          const sen = toSen(v);
          last.current = sen;
          onChange(sen);
        }}
        onBlur={() => text && setText((toSen(text) / 100).toFixed(2))}
      />
    </div>
  );
}

export function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="toggle">
      <div>
        <div>{label}</div>
        {hint && <div className="muted small">{hint}</div>}
      </div>
      <button className={cls("switch", on && "on")} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
    </div>
  );
}

export function Seg<V extends string>({ value, options, onChange }: { value: V; options: { v: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.v} role="tab" aria-selected={value === o.v} className={cls(value === o.v && "on")} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<V extends string>({ value, options, onChange }: { value: V; options: { v: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o.v} className={cls("chip", value === o.v && "on")} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function AccountSelect({ books, value, onChange, options, check, label }: { books: Books; value: string; onChange: (c: string) => void; options: { code: string }[]; check?: boolean; label?: string }) {
  const { lang, prefs } = useApp();
  return (
    <select className={cls("input", check && "check")} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {!options.some((o) => o.code === value) && <option value="">—</option>}
      {options.map((o) => {
        const a = books.accounts.find((x) => x.code === o.code);
        return (
          <option key={o.code} value={o.code}>
            {prefs.advanced ? `${o.code} · ` : ""}
            {accName(a, lang)}
          </option>
        );
      })}
    </select>
  );
}

export function Amount({ sen, brackets, cls: c }: { sen: number; brackets?: boolean; cls?: string }) {
  return <span className={c}>{fmtRM(sen, { brackets })}</span>;
}

export function DateText({ date }: { date: string }) {
  const { lang } = useApp();
  return <>{fmtDate(date, lang)}</>;
}

/** Step line of cash + bank through the month (UX R2). */
export function LineChart({ points, lang }: { points: { date: string; sen: number }[]; lang: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const w = 320;
  const h = 120;
  const pad = 6;
  const { min, max } = useMemo(() => {
    let mn = 0;
    let mx = 1;
    for (const p of points) {
      mn = Math.min(mn, p.sen);
      mx = Math.max(mx, p.sen);
    }
    return { min: mn, max: mx };
  }, [points]);
  if (!points.length) return null;
  const x = (i: number) => pad + (i / Math.max(1, points.length - 1)) * (w - 2 * pad);
  const y = (v: number) => pad + (1 - (v - min) / (max - min || 1)) * (h - 2 * pad);
  let d = `M${x(0)},${y(points[0].sen)}`;
  for (let i = 1; i < points.length; i++) d += ` H${x(i)} V${y(points[i].sen)}`;
  const area = `${d} V${y(Math.max(min, 0))} H${x(0)} Z`;
  const cur = sel ?? points.length - 1;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${w} ${h + 18}`} role="img" aria-label="Cash and bank by day">
        <path d={area} fill="#0E6B4E" opacity="0.08" />
        {min < 0 && <line x1={pad} x2={w - pad} y1={y(0)} y2={y(0)} stroke="#a3261b" strokeDasharray="3 3" strokeWidth="1" />}
        <path d={d} fill="none" stroke="#0E6B4E" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx={x(cur)} cy={y(points[cur].sen)} r="5" fill="#0E6B4E" stroke="#fff" strokeWidth="2" />
        <text x={pad} y={h + 15} fontSize="11" fill="#5B6660">{fmtDate(points[0].date, lang).replace(/ \d{4}$/, "")}</text>
        <text x={w - pad} y={h + 15} fontSize="11" fill="#5B6660" textAnchor="end">{fmtDate(points[points.length - 1].date, lang).replace(/ \d{4}$/, "")}</text>
        {points.map((p, i) => (
          <rect key={p.date} x={x(i) - (w / points.length) / 2} y={0} width={w / points.length} height={h} fill="transparent" onClick={() => setSel(i)} onMouseEnter={() => setSel(i)} />
        ))}
      </svg>
      <div className="tip">
        {fmtDate(points[cur].date, lang)} · <b>{fmtRM(points[cur].sen)}</b>
      </div>
    </div>
  );
}

export function Bars({ rows, total }: { rows: { label: string; sen: number }[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.sen));
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar" key={r.label}>
          <div className="lbl">
            <span>{r.label}</span>
            <span>
              {fmtRM(r.sen)} · {total ? Math.round((r.sen / total) * 100) : 0}%
            </span>
          </div>
          <div className="track">
            <div className="fill" style={{ width: `${(r.sen / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Spinner({ text }: { text?: string }) {
  return (
    <div className="center">
      <div className="spinner" />
      {text && <p className="muted">{text}</p>}
    </div>
  );
}

export function Badge({ cls: c, children }: { cls: string; children: ReactNode }) {
  return <span className={cls("badge", c)}>{children}</span>;
}

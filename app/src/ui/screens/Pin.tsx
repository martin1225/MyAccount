import { useState } from "react";
import { hashPin, useApp } from "../../state/app";
import { ILogo } from "../icons";
import { cls } from "../../lib/util";

function Pad({ onDigit, onDel }: { onDigit: (d: string) => void; onDel: () => void }) {
  return (
    <div className="pinpad">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k, i) =>
        k === "" ? <span key={i} /> : (
          <button key={i} onClick={() => (k === "⌫" ? onDel() : onDigit(k))} aria-label={k === "⌫" ? "Delete" : k}>{k}</button>
        ),
      )}
    </div>
  );
}

export function PinLock() {
  const { t, prefs, unlock, logout } = useApp();
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const add = async (d: string) => {
    const next = (pin + d).slice(0, 4);
    setPin(next);
    setWrong(false);
    if (next.length === 4) {
      if ((await hashPin(next)) === prefs.pinHash) unlock();
      else {
        setWrong(true);
        setPin("");
      }
    }
  };
  return (
    <div className="page plain center">
      <div className="hero"><div className="logo"><ILogo size={48} /></div><h2>{t("pinEnter")}</h2></div>
      <div className="dots">{[0, 1, 2, 3].map((i) => <i key={i} className={cls(i < pin.length && "on")} />)}</div>
      {wrong && <div className="danger">{t("pinWrong")}</div>}
      <Pad onDigit={add} onDel={() => setPin(pin.slice(0, -1))} />
      <button className="link" onClick={() => logout()}>{t("pinForgot")}</button>
    </div>
  );
}

export function PinSetup({ onDone }: { onDone: () => void }) {
  const { t, setPrefs, showToast } = useApp();
  const [first, setFirst] = useState("");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const add = async (d: string) => {
    const next = (pin + d).slice(0, 4);
    setPin(next);
    setErr("");
    if (next.length < 4) return;
    if (!first) {
      setFirst(next);
      setPin("");
    } else if (first === next) {
      setPrefs({ pinHash: await hashPin(next) });
      showToast(t("saved"));
      onDone();
    } else {
      setErr(t("pinMismatch"));
      setFirst("");
      setPin("");
    }
  };
  return (
    <div className="center">
      <h2>{first ? t("pinRepeat") : t("pinNew")}</h2>
      <div className="dots">{[0, 1, 2, 3].map((i) => <i key={i} className={cls(i < pin.length && "on")} />)}</div>
      {err && <div className="danger">{err}</div>}
      <Pad onDigit={add} onDel={() => setPin(pin.slice(0, -1))} />
    </div>
  );
}

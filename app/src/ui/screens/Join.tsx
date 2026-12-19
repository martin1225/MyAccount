// Staff / accountant join from a WhatsApp invite (ARCHITECTURE §4.3).
import { useState } from "react";
import { useApp } from "../../state/app";
import { Spinner } from "../components";
import { ILogo } from "../icons";
import { LangPicker, GoogleG } from "./Welcome";
import { signIn, pickFiles, type Profile } from "../../platform/google";
import { completeJoin, joinFileIds } from "../../data/googleSetup";
import { googleReady, pickerReady } from "../../config";

export function Join() {
  const { t, join, finishJoin, setPhase, showToast } = useApp();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState(false);

  if (!join) {
    // Staff on a new phone without the link.
    return (
      <div className="page plain">
        <div className="hero"><div className="logo"><ILogo size={48} /></div></div>
        <div className="info">{t("joinFailed")}</div>
        <button className="btn secondary" style={{ marginTop: 16 }} onClick={() => setPhase("welcome")}>{t("back")}</button>
      </div>
    );
  }

  const roleText = join.role === "staff" ? t("roleStaff") : t("roleAccountant");
  const doSignIn = async () => {
    setBusy(t("signingIn"));
    try {
      setProfile(await signIn());
    } catch {
      showToast(t("signInFailed"));
    } finally {
      setBusy("");
    }
  };
  const doPick = async () => {
    setFailed(false);
    try {
      if (pickerReady()) await pickFiles(joinFileIds(join), join.company);
      setBusy(t("loading"));
      await finishJoin(await completeJoin(profile!, join));
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setBusy("");
    }
  };

  if (busy) return <div className="page plain"><Spinner text={busy} /></div>;
  return (
    <div className="page plain">
      <div className="hero">
        <div className="logo"><ILogo size={48} /></div>
        <h1>{t("joinTitle", { company: join.company })}</h1>
        <p className="muted">{t("joinBody", { owner: join.ownerEmail, role: roleText })}</p>
      </div>
      <LangPicker />
      {!googleReady() ? (
        <div className="info">{t("googleNotReady")}</div>
      ) : !profile ? (
        <button className="btn" onClick={doSignIn}><GoogleG /> {t("continueGoogle")}</button>
      ) : (
        <>
          <div className="soft" style={{ marginBottom: 14 }}>{t("joinPick")}</div>
          <button className="btn" onClick={doPick}>{t("joinPickButton")}</button>
        </>
      )}
      {failed && <div className="danger" style={{ marginTop: 14 }}>{t("joinFailed")}</div>}
    </div>
  );
}

// Setup, invites and recovery on Google Drive (PRD §11.5, DATA_DESIGN §2).
import type { Account, Books, Company, Lang, Role, Settings, User } from "../domain/types";
import { INBOX_TABS, LISTS_TABS, MAIN_TABS, SCHEMA_VERSION, T, inboxDef, objectToKv, objectToRow, rowToObject, type Cell, type TabDef } from "./schema";
import { batchUpdate, createFolder, createSpreadsheet, findFiles, readTabs, share, uploadFile, unshare } from "../platform/gapi";
import { nowISO, ulid } from "../lib/util";
import type { GoogleSession } from "./googleStore";
import type { Profile } from "../platform/google";
import { defaultPrivate } from "./store";
import { appUrl } from "../config";

const headerOf = (def: TabDef) => def.cols.map((c) => c[0]);
const kv = (o: Record<string, Cell>) => Object.entries(o);

export interface SetupAnswers {
  company: Company;
  settings: Settings;
  accounts: Account[];
  lang: Lang;
}

/** Create the folder, Main Books, Lists, private file and attachments (one tap: "Create my books"). */
export async function createCompanyFiles(profile: Profile, a: SetupAnswers): Promise<GoogleSession> {
  const companyId = ulid();
  const userId = ulid();
  const props = { myaccount: "", company_id: companyId };
  const folderId = await createFolder(`MyAccount – ${a.company.name}`, undefined, { ...props, myaccount: "folder" });
  const attachmentsFolderId = await createFolder("Attachments", folderId);
  const ownerAttachments = await createFolder("Owner", attachmentsFolderId);
  const company = { ...a.company, owner_email: profile.email };

  const lists = await createSpreadsheet(
    "MyAccount – Lists",
    LISTS_TABS.map((t) => {
      const def = T[t] as TabDef;
      if (t === "Meta") return { title: t, header: ["key", "value"], rows: kv({ schema_version: SCHEMA_VERSION, file_role: "lists", company_id: companyId }) };
      if (t === "Company") return { title: t, header: ["key", "value"], rows: objectToKv(company).slice(1) };
      if (t === "Settings") return { title: t, header: ["key", "value"], rows: objectToKv(a.settings).slice(1) };
      if (t === "Accounts") return { title: t, header: headerOf(def), rows: a.accounts.map((x) => objectToRow(headerOf(def), x as never)) };
      return { title: t, header: headerOf(def) };
    }),
    folderId,
    { ...props, myaccount: "lists" },
  );

  const owner: User = {
    user_id: userId, name: profile.name, email: profile.email, role: "owner", series_slot: 0,
    inbox_file_id: "", attachments_folder_id: ownerAttachments, status: "active", invited_at: nowISO(), removed_at: "",
  };
  const main = await createSpreadsheet(
    "MyAccount – Main Books",
    MAIN_TABS.map((t) => {
      const def = T[t] as TabDef;
      if (t === "Meta")
        return {
          title: t,
          header: ["key", "value"],
          rows: kv({ schema_version: SCHEMA_VERSION, file_role: "main_books", company_id: companyId, lists_file_id: lists.id, attachments_folder_id: attachmentsFolderId, folder_id: folderId, created_at: nowISO(), last_lock_at: "" }),
        };
      if (t === "Users") return { title: t, header: headerOf(def), rows: [objectToRow(headerOf(def), owner as never)] };
      return { title: t, header: headerOf(def) };
    }),
    folderId,
    { ...props, myaccount: "main_books", owner_email: profile.email },
  );

  const privateFileId = await uploadFile(
    new Blob([JSON.stringify(defaultPrivate(), null, 2)], { type: "application/json" }),
    "myaccount-private.json",
    folderId,
    "application/json",
  );

  // D8: warn on hand edits of app tabs; lock Owner-only Lists tabs to the Owner.
  await batchUpdate(lists.id, [
    ...["Company", "Settings", "Accounts", "Meta"].map((t) => ({
      addProtectedRange: { protectedRange: { range: { sheetId: lists.sheetIds[t] }, description: "Owner only — change this in the MyAccount app", warningOnly: false, editors: { users: [profile.email] } } },
    })),
    ...["Contacts", "Products", "SupplierMemory", "Log"].map((t) => ({
      addProtectedRange: { protectedRange: { range: { sheetId: lists.sheetIds[t] }, description: "Managed by the MyAccount app", warningOnly: true } },
    })),
  ]).catch(() => undefined);
  await batchUpdate(main.id, MAIN_TABS.map((t) => ({
    addProtectedRange: { protectedRange: { range: { sheetId: main.sheetIds[t] }, description: "Managed by the MyAccount app — edit in the app", warningOnly: true } },
  }))).catch(() => undefined);

  return {
    mode: "google", role: "owner", userId, email: profile.email, name: profile.name, slot: 0,
    companyId, companyName: company.name, ownerEmail: profile.email, folderId,
    mainId: main.id, listsId: lists.id, inboxId: "", attachmentsFolderId: ownerAttachments, privateFileId,
  };
}

/** Find the Owner's books again on a new phone. */
export async function restoreOwnerSession(profile: Profile, mainId: string): Promise<GoogleSession | null> {
  const tabs = await readTabs(mainId, ["Meta", "Users"]);
  const meta = Object.fromEntries((tabs.Meta || []).slice(1).map((r) => [String(r[0]), String(r[1] ?? "")]));
  const h = (tabs.Users || [])[0]?.map(String) || [];
  const users = (tabs.Users || []).slice(1).map((r) => rowToObject(h, r, T.Users) as unknown as User);
  const me = users.find((u) => u.email.toLowerCase() === profile.email.toLowerCase() && u.role === "owner");
  if (!me) return null;
  const lists = await readTabs(meta.lists_file_id, ["Company"]);
  const name = String((lists.Company || []).find((r) => r[0] === "name")?.[1] || "");
  const priv = await findFiles(`name = 'myaccount-private.json' and '${meta.folder_id}' in parents`).catch(() => []);
  return {
    mode: "google", role: "owner", userId: me.user_id, email: profile.email, name: me.name, slot: 0,
    companyId: meta.company_id, companyName: name, ownerEmail: profile.email, folderId: meta.folder_id || "",
    mainId, listsId: meta.lists_file_id, inboxId: "", attachmentsFolderId: me.attachments_folder_id, privateFileId: priv[0]?.id || "",
  };
}

// ---------- Invites (owner) ----------

export interface Invite {
  role: Role;
  name: string;
  email: string;
}

export interface InviteResult {
  user: User;
  link: string;
}

function freeSlot(users: User[]): number | null {
  const month = nowISO().slice(0, 7);
  const taken = new Set(
    users
      .filter((u) => u.role === "staff" && (u.status === "active" || u.removed_at.slice(0, 7) === month))
      .map((u) => Number(u.series_slot)),
  );
  for (let s = 1; s <= 9; s++) if (!taken.has(s)) return s;
  return null;
}

export async function inviteUser(session: GoogleSession, books: Books, inv: Invite): Promise<InviteResult> {
  const userId = ulid();
  const email = inv.email.trim().toLowerCase();
  let user: User;
  if (inv.role === "staff") {
    const slot = freeSlot(books.users);
    if (slot === null) throw new Error("no_slot");
    const props = { myaccount: "inbox", company_id: session.companyId, user_email: email };
    const inbox = await createSpreadsheet(
      `MyAccount – Inbox – ${inv.name}`,
      INBOX_TABS.map((t) => {
        const def = inboxDef(T[t] as TabDef);
        if (t === "Meta") return { title: t, header: ["key", "value"], rows: kv({ schema_version: SCHEMA_VERSION, file_role: "inbox", user_id: userId, series_slot: slot, role: "staff", company_id: session.companyId, owner_email: session.ownerEmail, lists_file_id: session.listsId }) };
        return { title: t, header: headerOf(def) };
      }),
      session.folderId,
      props,
    );
    await batchUpdate(inbox.id, [
      { addProtectedRange: { protectedRange: { range: { sheetId: inbox.sheetIds.Meta }, description: "Owner only", warningOnly: false, editors: { users: [session.ownerEmail] } } } },
    ]).catch(() => undefined);
    await share(session.listsId, email, "writer");
    await share(inbox.id, email, "writer");
    user = { user_id: userId, name: inv.name, email, role: "staff", series_slot: slot, inbox_file_id: inbox.id, attachments_folder_id: "", status: "active", invited_at: nowISO(), removed_at: "" };
  } else {
    await share(session.mainId, email, "reader");
    await share(session.listsId, email, "reader");
    for (const u of books.users) if (u.inbox_file_id) await share(u.inbox_file_id, email, "reader");
    user = { user_id: userId, name: inv.name, email, role: "accountant", series_slot: "", inbox_file_id: "", attachments_folder_id: "", status: "active", invited_at: nowISO(), removed_at: "" };
  }
  return { user, link: inviteLink(session, user, books) };
}

export function inviteLink(session: GoogleSession, user: User, books: Books): string {
  const p = new URLSearchParams({
    join: "1",
    role: user.role,
    c: session.companyName,
    o: session.ownerEmail,
    u: user.user_id,
    l: session.listsId,
  });
  if (user.role === "staff") {
    p.set("i", user.inbox_file_id);
    p.set("s", String(user.series_slot));
  } else {
    p.set("m", session.mainId);
    p.set("x", books.users.filter((u) => u.inbox_file_id).map((u) => u.inbox_file_id).join(","));
  }
  return `${appUrl()}#${p.toString()}`;
}

export async function removeUser(session: GoogleSession, books: Books, user: User) {
  const files = [session.listsId, session.mainId, user.inbox_file_id, ...books.users.map((u) => u.inbox_file_id)].filter(Boolean);
  for (const f of new Set(files)) await unshare(f, user.email).catch(() => undefined);
}

/** When a new staff member joins, give existing accountants read access to their Inbox. */
export async function shareInboxWithAccountants(books: Books, inboxId: string) {
  for (const u of books.users) if (u.role === "accountant" && u.status === "active") await share(inboxId, u.email, "reader").catch(() => undefined);
}

// ---------- Join (staff / accountant) ----------

export interface JoinParams {
  role: Role;
  company: string;
  ownerEmail: string;
  userId: string;
  listsId: string;
  inboxId?: string;
  slot?: number;
  mainId?: string;
  inboxIds?: string[];
}

export function parseJoin(hash: string): JoinParams | null {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  if (p.get("join") !== "1") return null;
  const role = p.get("role") as Role;
  if (role !== "staff" && role !== "accountant") return null;
  return {
    role,
    company: p.get("c") || "",
    ownerEmail: p.get("o") || "",
    userId: p.get("u") || "",
    listsId: p.get("l") || "",
    inboxId: p.get("i") || undefined,
    slot: p.get("s") ? Number(p.get("s")) : undefined,
    mainId: p.get("m") || undefined,
    inboxIds: (p.get("x") || "").split(",").filter(Boolean),
  };
}

export function joinFileIds(j: JoinParams): string[] {
  return [j.listsId, j.inboxId, j.mainId, ...(j.inboxIds || [])].filter(Boolean) as string[];
}

export async function completeJoin(profile: Profile, j: JoinParams): Promise<GoogleSession> {
  // Check access (fails if the files were not picked or not shared with this Google account).
  await readTabs(j.listsId, ["Meta"]);
  let attachmentsFolderId = "";
  if (j.role === "staff") {
    const meta = await readTabs(j.inboxId!, ["Meta"]);
    const m = Object.fromEntries((meta.Meta || []).slice(1).map((r) => [String(r[0]), String(r[1] ?? "")]));
    if (m.user_id && m.user_id !== j.userId) throw new Error("wrong_invite");
    attachmentsFolderId = await createFolder(`MyAccount – ${j.company} – my receipts`);
  } else await readTabs(j.mainId!, ["Meta"]);
  return {
    mode: "google", role: j.role, userId: j.userId, email: profile.email, name: profile.name, slot: j.slot || 0,
    companyId: "", companyName: j.company, ownerEmail: j.ownerEmail, folderId: "",
    mainId: j.mainId || "", listsId: j.listsId, inboxId: j.inboxId || "", attachmentsFolderId, privateFileId: "",
  };
}

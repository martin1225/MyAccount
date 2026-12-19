// Thin Google Drive + Sheets REST helpers (drive.file scope only).
import { gfetch, gjson, jsonBody } from "./google";
import type { Cell } from "../data/schema";

const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

export const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
export const FOLDER_MIME = "application/vnd.google-apps.folder";

export async function createFolder(name: string, parent?: string, properties?: Record<string, string>): Promise<string> {
  const r = await gjson<{ id: string }>(
    `${DRIVE}/files?fields=id`,
    jsonBody({ name, mimeType: FOLDER_MIME, ...(parent ? { parents: [parent] } : {}), ...(properties ? { properties } : {}) }),
  );
  return r.id;
}

export interface NewTab {
  title: string;
  header: string[];
  rows?: Cell[][];
}

const cell = (v: Cell) =>
  typeof v === "number" ? { userEnteredValue: { numberValue: v } } : typeof v === "boolean" ? { userEnteredValue: { boolValue: v } } : { userEnteredValue: { stringValue: v } };

/** Create a Google Sheet with tabs and header rows, inside a folder. */
export async function createSpreadsheet(title: string, tabs: NewTab[], folderId: string, properties: Record<string, string>) {
  const ss = await gjson<{ spreadsheetId: string; sheets: { properties: { sheetId: number; title: string } }[] }>(
    SHEETS,
    jsonBody({
      properties: { title, locale: "en_GB", timeZone: "Asia/Kuala_Lumpur" },
      sheets: tabs.map((t, i) => ({
        properties: { title: t.title, index: i, gridProperties: { frozenRowCount: 1, rowCount: Math.max(100, (t.rows?.length || 0) + 50), columnCount: Math.max(t.header.length, 2) } },
        data: [{ startRow: 0, startColumn: 0, rowData: [t.header, ...(t.rows || [])].map((r) => ({ values: r.map(cell) })) }],
      })),
    }),
  );
  await gfetch(`${DRIVE}/files/${ss.spreadsheetId}?addParents=${folderId}&removeParents=root&fields=id`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ properties }),
  });
  const sheetIds: Record<string, number> = {};
  for (const s of ss.sheets) sheetIds[s.properties.title] = s.properties.sheetId;
  return { id: ss.spreadsheetId, sheetIds };
}

export async function batchUpdate(spreadsheetId: string, requests: object[]) {
  if (!requests.length) return;
  await gjson(`${SHEETS}/${spreadsheetId}:batchUpdate`, jsonBody({ requests }));
}

/** Atomic multi-tab append: one batchUpdate with appendCells for every tab. */
export async function appendRows(spreadsheetId: string, sheetIds: Record<string, number>, rowsByTab: Record<string, Cell[][]>) {
  const requests = Object.entries(rowsByTab)
    .filter(([, rows]) => rows.length)
    .map(([tab, rows]) => ({
      appendCells: { sheetId: sheetIds[tab], rows: rows.map((r) => ({ values: r.map(cell) })), fields: "userEnteredValue" },
    }));
  await batchUpdate(spreadsheetId, requests);
}

export interface SheetMeta {
  sheetIds: Record<string, number>;
}

export async function getSheetMeta(spreadsheetId: string): Promise<SheetMeta> {
  const r = await gjson<{ sheets: { properties: { sheetId: number; title: string } }[] }>(`${SHEETS}/${spreadsheetId}?fields=sheets.properties(sheetId,title)`);
  const sheetIds: Record<string, number> = {};
  for (const s of r.sheets) sheetIds[s.properties.title] = s.properties.sheetId;
  return { sheetIds };
}

/** Read whole tabs in one request. */
export async function readTabs(spreadsheetId: string, tabs: string[]): Promise<Record<string, Cell[][]>> {
  const q = tabs.map((t) => `ranges=${encodeURIComponent(t)}`).join("&");
  const r = await gjson<{ valueRanges: { range: string; values?: Cell[][] }[] }>(
    `${SHEETS}/${spreadsheetId}/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS`,
  );
  const out: Record<string, Cell[][]> = {};
  r.valueRanges.forEach((vr, i) => (out[tabs[i]] = vr.values || []));
  return out;
}

/** Write specific ranges (A1 notation) as raw values. */
export async function writeRanges(spreadsheetId: string, data: { range: string; values: Cell[][] }[]) {
  if (!data.length) return;
  await gjson(`${SHEETS}/${spreadsheetId}/values:batchUpdate`, jsonBody({ valueInputOption: "RAW", data }));
}

export async function clearRange(spreadsheetId: string, range: string) {
  await gjson(`${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`, jsonBody({}));
}

export async function modifiedTimes(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    ids.map(async (id) => {
      try {
        const r = await gjson<{ modifiedTime: string }>(`${DRIVE}/files/${id}?fields=modifiedTime`);
        out[id] = r.modifiedTime;
      } catch {
        out[id] = "";
      }
    }),
  );
  return out;
}

export async function findFiles(q: string): Promise<{ id: string; name: string; properties?: Record<string, string> }[]> {
  const r = await gjson<{ files: { id: string; name: string; properties?: Record<string, string> }[] }>(
    `${DRIVE}/files?q=${encodeURIComponent(q + " and trashed = false")}&fields=files(id,name,properties)&orderBy=createdTime desc&pageSize=20&includeItemsFromAllDrives=true&supportsAllDrives=true`,
  );
  return r.files;
}

export async function share(fileId: string, email: string, role: "writer" | "reader") {
  await gjson(`${DRIVE}/files/${fileId}/permissions?sendNotificationEmail=false&fields=id`, jsonBody({ type: "user", role, emailAddress: email }));
}

export async function unshare(fileId: string, email: string) {
  const r = await gjson<{ permissions: { id: string; emailAddress?: string; role: string }[] }>(
    `${DRIVE}/files/${fileId}/permissions?fields=permissions(id,emailAddress,role)`,
  );
  for (const p of r.permissions) {
    if (p.emailAddress?.toLowerCase() === email.toLowerCase() && p.role !== "owner") {
      await gfetch(`${DRIVE}/files/${fileId}/permissions/${p.id}`, { method: "DELETE" });
    }
  }
}

export async function uploadFile(blob: Blob, name: string, parent: string, mime = blob.type || "application/octet-stream"): Promise<string> {
  const boundary = "myaccount" + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: [parent], mimeType: mime });
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, blob, `\r\n--${boundary}--`]);
  const res = await gfetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
  return (await res.json()).id;
}

export async function updateFileContent(fileId: string, blob: Blob) {
  await gfetch(`${UPLOAD}/files/${fileId}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": blob.type || "application/json" }, body: blob });
}

export async function downloadFile(fileId: string): Promise<Blob> {
  const res = await gfetch(`${DRIVE}/files/${fileId}?alt=media`);
  return res.blob();
}

export function colLetter(n: number): string {
  let s = "";
  n += 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

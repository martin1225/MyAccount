// PDFs drawn on the phone (ARCHITECTURE §8). Pages are drawn on a canvas with the phone's own fonts,
// so English, Bahasa Melayu and 中文 all work without downloading fonts, then put into a PDF.

const W = 1240; // A4 at 150 dpi
const H = 1754;
const M = 90;
const FONT = `"Helvetica Neue", Arial, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`;

export type PdfRow =
  | { kind: "title"; text: string; right?: string }
  | { kind: "text"; text: string; size?: number; bold?: boolean; muted?: boolean; align?: "left" | "right" }
  | { kind: "pair"; left: string; right: string; bold?: boolean; indent?: number; size?: number; muted?: boolean }
  | { kind: "table"; cols: { text: string; width: number; align?: "left" | "right" }[]; header?: boolean; bold?: boolean }
  | { kind: "rule"; strong?: boolean }
  | { kind: "space"; h?: number };

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const ch of para.match(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff]+\s*|\s+/g) || [""]) {
      const test = line + ch;
      if (ctx.measureText(test).width > width && line) {
        out.push(line.trimEnd());
        line = ch.trimStart();
      } else line = test;
    }
    out.push(line.trimEnd());
  }
  return out;
}

export async function renderPdf(rows: PdfRow[], footer: string): Promise<Blob> {
  const pages: HTMLCanvasElement[] = [];
  let canvas!: HTMLCanvasElement;
  let ctx!: CanvasRenderingContext2D;
  let y = 0;
  const newPage = () => {
    canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "top";
    pages.push(canvas);
    y = M;
  };
  const font = (size: number, bold = false) => (ctx.font = `${bold ? "700" : "400"} ${size}px ${FONT}`);
  const need = (h: number) => {
    if (y + h > H - M - 40) newPage();
  };
  newPage();
  for (const r of rows) {
    if (r.kind === "space") {
      y += r.h ?? 20;
      continue;
    }
    if (r.kind === "rule") {
      need(10);
      ctx.fillStyle = r.strong ? "#16201B" : "#C9CFCB";
      ctx.fillRect(M, y + 4, W - 2 * M, r.strong ? 3 : 1.5);
      y += 14;
      continue;
    }
    if (r.kind === "title") {
      need(70);
      font(44, true);
      ctx.fillStyle = "#0E6B4E";
      ctx.fillText(r.text, M, y);
      if (r.right) {
        font(26, true);
        ctx.fillStyle = "#16201B";
        ctx.textAlign = "right";
        ctx.fillText(r.right, W - M, y + 12);
        ctx.textAlign = "left";
      }
      y += 70;
      continue;
    }
    if (r.kind === "text") {
      const size = r.size ?? 24;
      font(size, r.bold);
      ctx.fillStyle = r.muted ? "#5B6660" : "#16201B";
      for (const line of wrap(ctx, r.text, W - 2 * M)) {
        need(size * 1.4);
        if (r.align === "right") {
          ctx.textAlign = "right";
          ctx.fillText(line, W - M, y);
          ctx.textAlign = "left";
        } else ctx.fillText(line, M, y);
        y += size * 1.4;
      }
      continue;
    }
    if (r.kind === "pair") {
      const size = r.size ?? 24;
      font(size, r.bold);
      ctx.fillStyle = r.muted ? "#5B6660" : "#16201B";
      const x = M + (r.indent ?? 0);
      const lines = wrap(ctx, r.left, W - 2 * M - 300 - (r.indent ?? 0));
      need(size * 1.45 * lines.length);
      lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * 1.45));
      ctx.textAlign = "right";
      ctx.fillText(r.right, W - M, y);
      ctx.textAlign = "left";
      y += size * 1.45 * lines.length;
      continue;
    }
    if (r.kind === "table") {
      const size = 23;
      font(size, r.header || r.bold);
      ctx.fillStyle = r.header ? "#5B6660" : "#16201B";
      const total = r.cols.reduce((a, c) => a + c.width, 0);
      const avail = W - 2 * M;
      let x = M;
      const wrapped = r.cols.map((c) => wrap(ctx, c.text, (c.width / total) * avail - 16));
      const h = Math.max(...wrapped.map((w) => w.length)) * size * 1.4 + 6;
      need(h);
      r.cols.forEach((c, i) => {
        const cw = (c.width / total) * avail;
        wrapped[i].forEach((line, k) => {
          if (c.align === "right") {
            ctx.textAlign = "right";
            ctx.fillText(line, x + cw - 4, y + k * size * 1.4);
            ctx.textAlign = "left";
          } else ctx.fillText(line, x, y + k * size * 1.4);
        });
        x += cw;
      });
      y += h;
      if (r.header) {
        ctx.fillStyle = "#C9CFCB";
        ctx.fillRect(M, y, W - 2 * M, 1.5);
        y += 8;
      }
    }
  }
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages.length; i++) {
    const c = pages[i];
    const cx = c.getContext("2d")!;
    cx.font = `400 18px ${FONT}`;
    cx.fillStyle = "#5B6660";
    cx.fillText(`${footer}   ${i + 1}/${pages.length}`, M, H - M + 10);
    const jpg = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
    const img = await pdf.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    const page = pdf.addPage([595.28, 841.89]);
    page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  pdf.setProducer("MyAccount");
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

/** Share through the phone's share sheet (WhatsApp, email…), or download. */
export async function shareFile(blob: Blob, filename: string, text?: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], ...(text ? { text } : {}) });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}

export async function shareText(text: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch {
      /* fall through */
    }
  }
  location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Spreadsheet export as CSV (opens in Excel / Google Sheets). Cells that look like formulas are made safe. */
export function toCsv(rows: (string | number)[][]): Blob {
  const esc = (v: string | number) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = "'" + s;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return new Blob(["\ufeff" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
}

import { describe, expect, it } from "vitest";
import { findDate, parseReceipt } from "./receiptParser";

describe("receipt parser", () => {
  it("reads a typical Malaysian receipt", () => {
    const r = parseReceipt(`TESCO EXTRA
Lot 1, Jalan Ampang
Tel: 03-1234 5678
Date: 15/12/2026 14:03
Flour 2kg     12.90
Butter        25.50
SUBTOTAL      38.40
SST 0%         0.00
TOTAL RM      38.40
CASH          50.00
CHANGE        11.60`);
    expect(r.supplier).toBe("TESCO EXTRA");
    expect(r.date).toBe("2026-12-15");
    expect(r.totalSen).toBe(3840);
    expect(r.confident.total).toBe(true);
  });

  it("handles Malay and amount on the next line", () => {
    const r = parseReceipt(`Kedai Runcit Ali
JUMLAH
RM 1,250.00`);
    expect(r.totalSen).toBe(125000);
  });

  it("dates in several formats", () => {
    expect(findDate("3 Dis 2026")).toBe("2026-12-03");
    expect(findDate("2026-01-09")).toBe("2026-01-09");
    expect(findDate("09.01.26")).toBe("2026-01-09");
    expect(findDate("2026年12月5日")).toBe("2026-12-05");
  });

  it("falls back to the biggest amount", () => {
    const r = parseReceipt("Kopi 3.50\nRoti 2.00");
    expect(r.totalSen).toBe(350);
    expect(r.confident.total).toBe(false);
  });
});

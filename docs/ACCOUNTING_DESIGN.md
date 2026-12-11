# MyAccount — Accounting Design (Phase 2)

| | |
|---|---|
| **Status** | Draft v0.1 — **needs review by a Malaysian accountant before build** |
| **Last updated** | 2026-12-11 |
| **Depends on** | [PRD.md](PRD.md) v0.4 |
| **Next phase** | Phase 3 — Data design → [DATA_DESIGN.md](DATA_DESIGN.md) |

This document defines the accounting rules MyAccount follows behind the scenes: account codes, the double entry for every entry type, tax handling and how each report is calculated. Users never see most of this; developers and accountants do.

---

## 1. Accounting principles

| # | Principle | Detail |
|---|---|---|
| P1 | **Double entry, accrual basis** | Every transaction is one journal with ≥ 2 lines; total debit = total credit. Sales are recognised when invoiced, costs when billed (needed for invoices, "who owes me" and a correct balance sheet). |
| P2 | **Amounts in sen** | Stored as whole numbers of sen (RM12.50 → `1250`) to avoid rounding errors. Displayed as RM with 2 decimals. |
| P3 | **Nothing is deleted** | A mistake is fixed by **voiding**: the app posts a reversing journal (same lines, debit and credit swapped) linked to the original. Both stay visible in the audit trail. |
| P4 | **Reversal date** | The reversal uses the **original date** if that month is not locked; otherwise the void date. |
| P5 | **No year-end closing journals** | Profit for the year and accumulated profit are **calculated at report time** from revenue and expense accounts. This keeps the data simple and lets past years be corrected without re-closing. |
| P6 | **No stock tracking (MVP)** | Purchases of ingredients / goods go straight to Cost of Sales. Year-end closing stock, if material, is adjusted by the accountant with a manual journal (accounts 1200 / 5900). |
| P7 | **No depreciation (MVP)** | Equipment is recorded as an asset at cost. Depreciation is posted by the accountant at year-end via manual journal (accounts 1590 / 6800). Automatic depreciation: v1.1. |
| P8 | **SST is single-stage** | SST paid to suppliers is **not claimable**; it is part of the cost. Only SST charged to customers (output tax) is tracked, in SST Payable. |

---

## 2. Account code structure

4-digit codes. The first digit is the account class.

| Range | Class | Normal balance | Report |
|---|---|---|---|
| 1000–1099 | **Money accounts** (cash, bank, e-wallet) | Debit | Balance Sheet; drives Cash Flow |
| 1100–1499 | Other current assets | Debit | Balance Sheet |
| 1500–1999 | Non-current assets (equipment etc.) | Debit (1590 credit) | Balance Sheet |
| 2000–2499 | Current liabilities | Credit | Balance Sheet |
| 2500–2999 | Non-current liabilities (loans) | Credit | Balance Sheet |
| 3000–3999 | Equity | Credit (3100 debit) | Balance Sheet |
| 4000–4999 | Revenue & other income | Credit | P&L |
| 5000–5999 | Cost of sales | Debit | P&L |
| 6000–6999 | Expenses | Debit | P&L |

**Rules**
- **System accounts** (marked ⚙ below) are used by the entry rules. They can be renamed but not deleted or moved.
- Users can **add** accounts inside a range (the app proposes the next free code), **rename** any account, and **hide** unused ones. An account with transactions can never be deleted.
- Money accounts: setup creates *Cash in Hand*. Each bank or e-wallet the user adds gets the next code (1010 Maybank, 1011 CIMB, 1030 TNG eWallet…).

---

## 3. Chart of accounts templates

`Tpl`: **Both** = in both templates · **F&B** = F&B only · **Home** = home-based solopreneur only · **Sole** / **Sdn** = depends on business structure.
`CF`: Cash Flow group for the direct-method cash flow (§7.3) — **Op** operating · **Inv** investing · **Fin** financing · **—** money account itself.

*Translations are a first draft and must be reviewed by native speakers with accounting knowledge (PRD §6.1 rule 6).*

### 3.1 Assets

| Code | English | Bahasa Melayu | 中文 | Tpl | CF |
|---|---|---|---|---|---|
| 1000 ⚙ | Cash in Hand | Tunai di Tangan | 库存现金 | Both | — |
| 1010 | Bank Account | Akaun Bank | 银行账户 | Both | — |
| 1030 | E-Wallet | E-Dompet | 电子钱包 | Both | — |
| 1040 | Petty Cash | Tunai Runcit | 零用现金 | F&B | — |
| 1100 ⚙ | Trade Receivables *(customers owe me)* | Penghutang Perdagangan | 应收账款 | Both | Op |
| 1150 | Deposits & Prepayments | Deposit dan Bayaran Pendahuluan | 押金及预付款项 | Both | Op |
| 1160 | Other Receivables | Penghutang Lain | 其他应收款 | Both | Op |
| 1200 ⚙ | Stock *(accountant use)* | Stok | 存货 | Both | Op |
| 1500 | Furniture & Fittings | Perabot dan Lekapan | 家具及装置 | Both | Inv |
| 1510 | Kitchen Equipment | Peralatan Dapur | 厨房设备 | F&B | Inv |
| 1511 | Equipment & Machines | Peralatan dan Mesin | 设备及机器 | Home | Inv |
| 1520 | Computers & Phones | Komputer dan Telefon | 电脑及手机 | Both | Inv |
| 1530 | Motor Vehicles | Kenderaan Bermotor | 汽车 | Both | Inv |
| 1540 | Renovation | Pengubahsuaian | 装修 | F&B | Inv |
| 1590 ⚙ | Accumulated Depreciation | Susut Nilai Terkumpul | 累计折旧 | Both | Inv |

### 3.2 Liabilities

| Code | English | Bahasa Melayu | 中文 | Tpl | CF |
|---|---|---|---|---|---|
| 2000 ⚙ | Trade Payables *(I owe suppliers)* | Pemiutang Perdagangan | 应付账款 | Both | Op |
| 2050 | Other Payables & Accruals | Pemiutang Lain dan Akruan | 其他应付款及应计费用 | Both | Op |
| 2100 ⚙ | SST Payable | SST Perlu Dibayar | 应付销售与服务税 | Both (if SST on) | Op |
| 2150 ⚙ | Customer Deposits Received | Deposit Pelanggan | 客户订金 | Both | Op |
| 2200 ⚙ | Amount Due to Director | Amaun Terhutang kepada Pengarah | 应付董事款项 | Sdn | Fin |
| 2500 | Loan | Pinjaman | 贷款 | Both | Fin |

### 3.3 Equity

| Code | English | Bahasa Melayu | 中文 | Tpl | CF |
|---|---|---|---|---|---|
| 3000 ⚙ | Owner's Capital | Modal Pemilik | 业主资本 | Sole | Fin |
| 3100 ⚙ | Drawings | Ambilan | 业主提款 | Sole | Fin |
| 3000 ⚙ | Share Capital | Modal Saham | 股本 | Sdn | Fin |
| 3900 ⚙ | Accumulated Profit *(calculated, §7.2)* | Keuntungan Terkumpul | 累计利润 | Sole | — |
| 3900 ⚙ | Retained Earnings *(calculated, §7.2)* | Pendapatan Tertahan | 保留盈余 | Sdn | — |
| 3950 ⚙ | Opening Balance *(to be reviewed by accountant)* | Baki Pembukaan | 期初余额 | Both | Fin |

### 3.4 Revenue & other income

| Code | English | Bahasa Melayu | 中文 | Tpl | CF |
|---|---|---|---|---|---|
| 4000 | Food Sales | Jualan Makanan | 食品销售 | F&B | Op |
| 4010 | Beverage Sales | Jualan Minuman | 饮料销售 | F&B | Op |
| 4020 | Catering & Event Sales | Jualan Katering dan Majlis | 餐饮承办收入 | F&B | Op |
| 4030 | Delivery Platform Sales *(GrabFood, foodpanda, ShopeeFood)* | Jualan Platform Penghantaran | 外卖平台销售 | F&B | Op |
| 4040 | Service Charge | Caj Perkhidmatan | 服务费收入 | F&B | Op |
| 4000 | Product Sales | Jualan Produk | 产品销售 | Home | Op |
| 4010 | Service Income | Pendapatan Perkhidmatan | 服务收入 | Home | Op |
| 4020 | Online Marketplace Sales *(Shopee, Lazada, TikTok Shop)* | Jualan Pasaran Dalam Talian | 网店平台销售 | Home | Op |
| 4800 | Discounts Given | Diskaun Diberi | 销售折扣 | Both | Op |
| 4900 | Other Income *(interest, rebates)* | Pendapatan Lain | 其他收入 | Both | Op |
| 4950 ⚙ | Rounding Adjustment | Pelarasan Pembundaran | 四舍五入调整 | Both | Op |

Platform sales are recorded **gross**; the platform's commission goes to 6200 (see E01).

### 3.5 Cost of sales

| Code | English | Bahasa Melayu | 中文 | Tpl | CF |
|---|---|---|---|---|---|
| 5000 | Food Ingredients | Bahan Mentah Makanan | 食材 | F&B | Op |
| 5010 | Beverage Ingredients | Bahan Minuman | 饮料原料 | F&B | Op |
| 5020 | Packaging & Takeaway Containers | Pembungkusan dan Bekas Bungkus | 包装及外带容器 | F&B | Op |
| 5000 | Raw Materials | Bahan Mentah | 原材料 | Home | Op |
| 5010 | Goods Bought for Resale | Barang Dibeli untuk Dijual Semula | 转售商品采购 | Home | Op |
| 5020 | Packaging | Pembungkusan | 包装材料 | Home | Op |
| 5900 ⚙ | Stock Adjustment *(accountant use)* | Pelarasan Stok | 存货调整 | Both | — |

### 3.6 Expenses

| Code | English | Bahasa Melayu | 中文 | Tpl | CF |
|---|---|---|---|---|---|
| 6000 | Rent | Sewa | 租金 | Both | Op |
| 6010 | Electricity & Water | Elektrik dan Air | 水电费 | Both | Op |
| 6020 | Cooking Gas | Gas Memasak | 煮食燃气 | F&B | Op |
| 6030 | Internet & Phone | Internet dan Telefon | 网络及电话费 | Both | Op |
| 6100 | Salaries & Wages | Gaji dan Upah | 薪金及工资 | Both | Op |
| 6110 | EPF, SOCSO & EIS (Employer) | KWSP, PERKESO dan SIP (Majikan) | 公积金、社险及就业保险（雇主） | Both | Op |
| 6120 | Staff Meals & Welfare | Makan dan Kebajikan Pekerja | 员工膳食及福利 | F&B | Op |
| 6200 | Platform & Payment Fees *(Grab, Shopee, card/QR fees)* | Caj Platform dan Pembayaran | 平台及支付手续费 | Both | Op |
| 6210 | Bank Charges | Caj Bank | 银行手续费 | Both | Op |
| 6300 | Advertising & Marketing | Pengiklanan dan Pemasaran | 广告及营销 | Both | Op |
| 6400 | Delivery & Postage | Penghantaran dan Pos | 运送及邮费 | Both | Op |
| 6410 | Transport & Travel *(fuel, toll, parking)* | Pengangkutan dan Perjalanan | 交通及差旅 | Both | Op |
| 6500 | Repairs & Maintenance | Pembaikan dan Penyelenggaraan | 维修保养 | Both | Op |
| 6510 | Cleaning & Pest Control | Pembersihan dan Kawalan Perosak | 清洁及除虫 | F&B | Op |
| 6520 | Kitchen Supplies & Small Utensils | Bekalan Dapur dan Perkakas Kecil | 厨房用品及小器具 | F&B | Op |
| 6530 | Small Tools & Equipment | Alatan dan Peralatan Kecil | 小型工具及设备 | Home | Op |
| 6600 | Licences, Permits & Fees | Lesen, Permit dan Yuran | 执照、准证及规费 | Both | Op |
| 6610 | Professional Fees *(accounting, tax, legal)* | Yuran Profesional | 专业服务费 | Both | Op |
| 6620 | Insurance | Insurans | 保险 | Both | Op |
| 6700 | Software & Subscriptions | Perisian dan Langganan | 软件及订阅 | Both | Op |
| 6710 | Office Supplies & Stationery | Bekalan Pejabat dan Alat Tulis | 办公用品及文具 | Both | Op |
| 6800 ⚙ | Depreciation *(accountant use in MVP)* | Susut Nilai | 折旧 | Both | — |
| 6900 ⚙ | Loan Interest | Faedah Pinjaman | 贷款利息 | Both | Op |
| 6990 | Miscellaneous | Pelbagai | 杂项 | Both | Op |
| 6999 ⚙ | Uncategorised *(to sort later)* | Belum Dikategorikan | 未分类 | Both | Op |

**Template sizes:** F&B ≈ 50 accounts, Home ≈ 47 accounts. Small enough to scroll, big enough that most entries fit without adding accounts.

---

## 4. Entry types → double entry

Notation: **Money** = the money account the user picks (1000–1099). **Sales a/c**, **Cost a/c**, **Expense a/c** = suggested by the app from the template, editable. Lines with SST appear only when SST is on (§5).

### 4.1 Entry type rules

| ID | Plain wording (EN) | Journal — Sole proprietor | Sdn Bhd difference | Profit? | Doc |
|---|---|---|---|---|---|
| E00 | Opening balances *(setup wizard only)* | See §4.3 | See §4.3 | No | — |
| E01 | Sale — customer paid now | Dr Money · Cr Sales a/c · Cr 2100 SST | — | Income | CS |
| E02 | Sale — customer pays later | Dr 1100 · Cr Sales a/c · Cr 2100 SST | — | Income | INV |
| E03 | Customer paid an invoice | Dr Money · Cr 1100 | — | No | OR |
| E04 | Other income *(bank interest, rebate)* | Dr Money · Cr 4900 | — | Income | — |
| E05 | Bought ingredients / goods to sell | Dr Cost a/c (5xxx) · Cr Money *(paid now)* or Cr 2000 *(pay later)* | — | Cost | — |
| E06 | Paid a business expense | Dr Expense a/c (6xxx) · Cr Money | — | Expense | — |
| E07 | Received a bill — pay later | Dr Cost / Expense a/c · Cr 2000 | — | Cost / Expense | — |
| E08 | Paid a supplier's bill | Dr 2000 · Cr Money | — | No | — |
| E09 | Bought equipment / long-term item | Dr Asset a/c (15xx) · Cr Money or Cr 2000 | — | No *(depreciated later)* | — |
| E10 | Owner put money into the business | Dr Money · Cr 3000 | Cr **2200** *(director's advance)* | No | — |
| E11 | Owner paid a business cost with personal money | Dr Cost / Expense a/c · Cr 3000 | Cr **2200** | Cost / Expense | — |
| E12 | Owner took money out for personal use | Dr 3100 · Cr Money | Dr **2200** — see warning below | No | — |
| E13 | Received a loan | Dr Money · Cr 2500 | — | No | — |
| E14 | Repaid a loan | Dr 2500 *(principal)* · Dr 6900 *(interest)* · Cr Money | — | Interest only | — |
| E15 | Moved money between my accounts | Dr Money (to) · Cr Money (from) | — | No | — |
| E16 | Manual journal *(Advanced mode)* | User-defined lines, must balance | — | Depends | — |
| E17 | Paid SST to Customs *(only if SST on)* | Dr 2100 · Cr Money | — | No | — |

### 4.2 Rules attached to the entry types

| Rule | Applies to | Behaviour |
|---|---|---|
| **Fees deducted** | E01 | Optional field "Fees deducted by platform / bank" (e.g. GrabFood commission, card/QR fee). Adds **Dr 6200** and reduces the amount received. Example: Grab sales RM100, commission RM30 → Dr Bank 70 · Dr 6200 30 · Cr 4030 100. |
| **Split payment** | E01 | A daily sales summary can be split across money accounts: e.g. Cash RM420 + QR RM380 → Dr 1000 420 · Dr 1010 380 · Cr 4000 800. |
| **Cash rounding** | E01 (Cash only) | Bills paid in cash are rounded to the nearest 5 sen; the difference goes to **4950**. |
| **Partial payments** | E03, E08 | One payment can settle one or several invoices / bills, fully or partly. **Overpayment is blocked** in MVP. |
| **Equipment threshold** | E09 | If the amount is below the fixed-asset threshold (default RM1,000), the app suggests "This looks like a small item — record as expense (6520/6530)?" The user may keep it as an asset. |
| **Interest split** | E14 | "How much of this payment is interest? (see your loan statement). Not sure? Leave 0 — your accountant can adjust." |
| **Director warning** | E12 (Sdn Bhd) | If 2200 would turn into a **debit** balance (the company lending money to its director), warn: "A company generally cannot lend money to its director. Talk to your accountant about salary, director's fee or dividends." Lending to directors is restricted under the Companies Act 2016. |
| **Discounts** | E01, E02 | A document-level discount is posted to **4800 Discounts Given** (Dr), so gross sales stay visible. |
| **Same supplier, same account** | E05–E07 | The account chosen last time for the same supplier is suggested first (v1.1 learning; MVP uses the last choice). |

### 4.3 Opening balances (E00, setup wizard)

The wizard asks: *"Did your business start today, or was it already running?"*

**A. New business (starting today)**
- "How much cash and bank money are you putting into the business?"
  - Sole proprietor: Dr Money · Cr **3000 Owner's Capital**.
  - Sdn Bhd: "What is your paid-up share capital? (from your SSM documents)" → that part Cr **3000 Share Capital**; the rest Cr **2200 Amount Due to Director**.

**B. Existing business (already running)**
- Asks for cash / bank balances, and optionally: who owes you, who you owe, equipment, loans.
- Each balance is posted against **3950 Opening Balance**. Home shows "Ask your accountant to review your opening balances" until 3950 is cleared by a manual journal.

### 4.4 Plain wording in three languages

*Draft — must be reviewed by native speakers with accounting knowledge. Sdn Bhd variants replace "Owner" with "Director".*

| ID | English | Bahasa Melayu | 中文 | Accounting term (small text) |
|---|---|---|---|---|
| E01 | Sale — customer paid now | Jualan — pelanggan bayar sekarang | 销售 — 客户即时付款 | Cash sale · Jualan tunai · 现金销售 |
| E02 | Sale — customer pays later | Jualan — pelanggan bayar kemudian | 销售 — 客户稍后付款 | Credit sale · Jualan kredit · 赊销 |
| E03 | Customer paid an invoice | Pelanggan bayar invois | 客户支付发票 | Receipt from customer · Terimaan daripada penghutang · 收回应收款 |
| E04 | Other income (e.g. bank interest, rebate) | Pendapatan lain (cth. faedah bank, rebat) | 其他收入（如银行利息、回扣） | Other income · Pendapatan lain · 其他收入 |
| E05 | Bought ingredients / goods to sell | Beli bahan / barang untuk dijual | 购买食材／转售商品 | Purchases · Belian · 采购 |
| E06 | Paid a business expense | Bayar perbelanjaan perniagaan | 支付业务开销 | Expense · Perbelanjaan · 费用 |
| E07 | Received a bill — pay later | Terima bil — bayar kemudian | 收到账单 — 稍后付款 | Credit purchase · Belian kredit · 赊购 |
| E08 | Paid a supplier's bill | Bayar bil pembekal | 支付供应商账单 | Payment to supplier · Bayaran kepada pemiutang · 支付应付款 |
| E09 | Bought equipment / long-term item | Beli peralatan / barang jangka panjang | 购买设备／长期资产 | Fixed asset · Aset tetap · 固定资产 |
| E10 | Owner put money into the business | Pemilik masukkan wang ke dalam perniagaan | 业主注资 | Capital · Modal · 资本 |
| E11 | Owner paid a business cost with personal money | Pemilik bayar kos perniagaan dengan wang sendiri | 业主以私人钱支付业务开销 | Capital contribution · Sumbangan modal · 业主出资 |
| E12 | Owner took money out for personal use | Pemilik ambil wang untuk kegunaan peribadi | 业主提款作私人用途 | Drawings · Ambilan · 业主提款 |
| E13 | Received a loan | Terima pinjaman | 收到贷款 | Loan · Pinjaman · 贷款 |
| E14 | Repaid a loan | Bayar balik pinjaman | 偿还贷款 | Loan repayment · Bayaran balik pinjaman · 还款 |
| E15 | Moved money between my accounts | Pindah wang antara akaun sendiri | 在自己账户之间转账 | Transfer · Pindahan · 转账 |
| E16 | Manual journal | Jurnal manual | 手动日记账 | Journal entry · Catatan jurnal · 日记账分录 |
| E17 | Paid SST to Customs | Bayar SST kepada Kastam | 向关税局缴交SST | SST payment · Bayaran SST · 缴交SST |

### 4.5 Documents → entries

| Document | Posts | Notes |
|---|---|---|
| Quotation (QT, v1.1) | Nothing | Can convert to DO / Invoice |
| Delivery Order (DO) | Nothing | No stock tracking in MVP. Converts to Invoice |
| Invoice (INV) | E02 | Due date = date + payment terms |
| Cash Sale (CS) | E01 | |
| Official Receipt (OR) | E03 | Allocated to one or more invoices |
| Credit Note (CN, v1.1) | Reverse of E02 (Dr Sales a/c, Dr 2100 · Cr 1100 or Money) | |

---

## 5. SST (Sales and Service Tax)

### 5.1 Settings
| Setting | Default | Notes |
|---|---|---|
| SST registered? | **No** | The wizard says: "Most new small businesses don't need to register. Not sure? Ask your accountant." |
| SST registration no. | — | Printed on documents when registered |
| Service tax rate | **6%** for F&B template, **8%** for Home template | Editable. Per research (§8): F&B services 6%, most other taxable services 8% |
| Prices include SST? | No | If Yes, the app works the tax out backwards from the price |
| Taxable per product / line | Yes when SST on | Some items can be marked not taxable |

Sales tax on manufactured goods is **out of scope for MVP**. Home producers are normally below the registration threshold, and many basic foods are exempt; flag for the accountant if a user manufactures taxable goods.

### 5.2 Calculation
- Tax is calculated **per line**, then the document total tax is rounded to the nearest sen.
- Tax exclusive: tax = net × rate. Tax inclusive: tax = gross × rate ÷ (1 + rate).
- Output tax is credited to **2100 SST Payable**; payment to Customs is **E17**.
- **Purchases: no input tax.** The full amount paid to suppliers, including any SST they charged, goes to the cost / expense account (P8).

### 5.3 SST summary report
- Grouped by **taxable period of two months**, to help prepare the SST-02 return.
- Shows taxable sales, tax charged, tax received and tax paid to Customs.
- **To confirm with an accountant:** whether the summary should follow the **payment-received basis** for service tax (tax due when the customer pays, or at 12 months if unpaid). The report will offer both "invoiced" and "received" columns until confirmed.

---

## 6. e-Invoice — Phase 2 findings

Researched on 2026-12-11. The sources found were mostly third-party summaries, not the official guideline text, so the exact figures must be checked against the current LHDN e-Invoice General Guideline on hasil.gov.my before launch.

| Finding | Detail |
|---|---|
| **Exemption threshold** | Multiple sources report that **General Guideline v4.8 (dated 30 August 2026) raised the exemption threshold from RM1 million to RM3 million** annual turnover. One source also notes it may not apply where a related company or shareholder has turnover of RM3 million or more. |
| **Phase 4 (RM1m–RM5m, before v4.8)** | Started 1 January 2026, with a penalty-free grace period reported to run to 31 December 2027. |
| **Smaller businesses** | The earlier plan to bring the RM150,000–RM500,000 band into scope on 1 July 2026 was dropped. |
| **RM10,000 rule** | For businesses in scope, any single transaction of RM10,000 or more needs its own individual e-Invoice (no consolidation). |

**Implications for MyAccount**
1. **Almost all target users (new F&B and home-based businesses) are exempt.** The e-Invoice toggle stays **OFF by default**, as the PRD planned.
2. When switched ON, MyAccount stays "e-Invoice ready" (PRD §10): collects the required fields, validates them, blocks consolidation for transactions ≥ RM10,000, and prepares the consolidated summary for the MyInvois portal.
3. **Receiving e-Invoices:** even exempt businesses receive e-Invoices from bigger suppliers. Smart Scan should read the supplier's **e-Invoice UIN / QR code** and store it with the bill.
4. The wizard shows a short info line: "Turnover below RM3 million? You're likely exempt from e-Invoice for now." (wording to update whenever LHDN changes the threshold).

---

## 7. Reports — how they are calculated

All reports are built from journal lines (Main Books + all Staff Inboxes, PRD §11.2). Voided journals and their reversals cancel out and are hidden from beginner reports.

### 7.1 Profit & Loss (for a date range)
```
Revenue (4xxx, credit − debit)
− Cost of sales (5xxx)
= Gross profit                         → show Gross margin % = Gross profit ÷ Revenue
− Expenses (6xxx)
= Net profit (or loss)
```
- **F&B extra:** **Food cost %** = (5000 + 5010 + 5020) ÷ (4000 + 4010 + 4020 + 4030). This is the key F&B health number.
- Each section has a "What does this mean?" line.

### 7.2 Balance Sheet (as at a date)
```
Assets       = sum of 1xxx (1590 negative)
Liabilities  = sum of 2xxx
Equity       = 3000 Capital (+ 3950 Opening Balance)
             − 3100 Drawings                        (sole proprietor)
             + Accumulated profit / Retained earnings = net profit of all previous financial years
             + Profit for this year                 = net profit from FY start to the date
Check: Assets = Liabilities + Equity (always true if every journal balances)
```

### 7.3 Cash Flow (direct method, for a date range)
- Consider every journal that has at least one **money account** line (1000–1099).
- **Transfers** (journals where all lines are money accounts) are excluded.
- For each other line in the journal, the cash effect is the **opposite of its own amount**. For example, Cr Sales 800 → +800 received; Dr 6200 30 → −30 paid. The parts always add up to the net money movement.
- Each part is grouped by the account's **CF group** (§3) into Operating / Investing / Financing and shown with plain labels:

| Group | Lines shown |
|---|---|
| Operating | Received from customers · Paid for purchases & expenses · SST paid · Other |
| Investing | Bought equipment · Sold equipment |
| Financing | Owner / director put in · Owner / director took out · Loans received · Loans repaid |

- Check: Opening cash + net change = Closing cash = sum of money accounts at the end date.

### 7.4 Who owes me / Who I owe (aging)
- Outstanding per invoice (or bill) = total − payments allocated to it.
- Grouped by days past the **due date**: Not yet due · 1–30 · 31–60 · 61–90 · Over 90.

### 7.5 Other reports
| Report | Rule |
|---|---|
| Trial Balance | Every account's debit and credit totals; grand totals must be equal |
| General Ledger | All lines per account with running balance |
| Journal | All journals in date order, including voids |
| SST summary | §5.3 |

---

## 8. Worked example — Aisyah's home bakery (sole proprietor, December 2026, no SST)

### 8.1 Transactions

| Date | What happened (plain) | Type | Journal |
|---|---|---|---|
| 1 Dec | Starts the business with RM500 cash and RM2,000 in the bank | E00-A | Dr 1000 500 · Dr 1010 2,000 · Cr 3000 2,500 |
| 2 Dec | Buys an oven, RM1,500, paid from bank | E09 | Dr 1511 1,500 · Cr 1010 1,500 |
| 5 Dec | Buys ingredients, RM400, paid from bank | E05 | Dr 5000 400 · Cr 1010 400 |
| 8 Dec | Sells cakes for cash, RM650 | E01 | Dr 1000 650 · Cr 4000 650 |
| 10 Dec | Invoices a café RM1,200, due in 30 days | E02 | Dr 1100 1,200 · Cr 4000 1,200 |
| 15 Dec | Shopee pays out: sales RM800 − fees RM120 = RM680 to bank | E01 + fees | Dr 1010 680 · Dr 6200 120 · Cr 4020 800 |
| 18 Dec | Packaging bill RM150, pay later | E07 | Dr 5020 150 · Cr 2000 150 |
| 20 Dec | Café pays RM700 of its invoice | E03 | Dr 1010 700 · Cr 1100 700 |
| 22 Dec | Takes RM300 from the bank for personal use | E12 | Dr 3100 300 · Cr 1010 300 |
| 28 Dec | Pays Facebook ads RM100 with her personal card | E11 | Dr 6300 100 · Cr 3000 100 |

### 8.2 Trial balance at 31 Dec

| Account | Debit | Credit |
|---|---:|---:|
| 1000 Cash in Hand | 1,150 | |
| 1010 Bank Account | 1,180 | |
| 1100 Trade Receivables | 500 | |
| 1511 Equipment & Machines | 1,500 | |
| 2000 Trade Payables | | 150 |
| 3000 Owner's Capital | | 2,600 |
| 3100 Drawings | 300 | |
| 4000 Product Sales | | 1,850 |
| 4020 Online Marketplace Sales | | 800 |
| 5000 Raw Materials | 400 | |
| 5020 Packaging | 150 | |
| 6200 Platform & Payment Fees | 120 | |
| 6300 Advertising & Marketing | 100 | |
| **Total** | **5,400** | **5,400** |

### 8.3 Profit & Loss, December 2026
| | RM |
|---|---:|
| Sales (1,850 + 800) | 2,650 |
| Cost of sales (400 + 150) | (550) |
| **Gross profit** (margin 79%) | **2,100** |
| Expenses (120 + 100) | (220) |
| **Net profit** | **1,880** |

### 8.4 Balance Sheet at 31 Dec 2026
| | RM |
|---|---:|
| Cash & bank (1,150 + 1,180) | 2,330 |
| Customers owe me | 500 |
| Equipment | 1,500 |
| **Total assets** | **4,330** |
| I owe suppliers | 150 |
| Owner's capital | 2,600 |
| Less: drawings | (300) |
| Profit this year | 1,880 |
| **Total liabilities + equity** | **4,330** ✓ |

### 8.5 Cash Flow, December 2026
| | RM |
|---|---:|
| Received from customers (650 + 800 + 700) | 2,150 |
| Paid for purchases & expenses (400 + 120) | (520) |
| **Net cash from operations** | **1,630** |
| Bought equipment | (1,500) |
| **Net cash from investing** | **(1,500)** |
| Owner put in | 2,500 |
| Owner took out | (300) |
| **Net cash from financing** | **2,200** |
| **Net change in cash** (opening 0) | **2,330** = closing cash & bank ✓ |

### 8.6 "Explain my numbers" (v1.1 preview)
> "You made **RM1,880 profit**, but cash from your business operations was **RM1,630**. That's because the café still owes you **RM500**, while you haven't paid the RM150 packaging bill yet, and you paid RM100 of ads with your own card."

(1,880 − 500 + 150 + 100 = 1,630.) This example will become an automated test in Phase 6.

---

## 9. Health checks (A6)

| Check | When | Message |
|---|---|---|
| Journal balances | Every save | Save blocked if debit ≠ credit |
| Trial balance | On load | "Your books don't balance — tap to repair" (should never happen; detects direct Sheet edits) |
| Money account negative | After save | "Your Cash in Hand is below zero — did you miss a sale or a transfer?" |
| Uncategorised items | Daily | "3 items need a category" (6999) |
| Miscellaneous too large | Monthly | If 6990 > 5% of expenses: "Try to use a more specific category" |
| Opening balances | Until cleared | "Ask your accountant to review your opening balances" (3950 ≠ 0) |
| Director's account debit | E12 (Sdn Bhd) | See §4.2 |
| Overdue invoices | Daily | "2 invoices are overdue (RM1,450)" |
| Unlocked staff entries | On open | "5 staff entries not yet locked" (PRD §11.2) |

---

## 10. Questions for the accountant review

| # | Question | Our proposal |
|---|---|---|
| AQ1 | Accrual basis for all users (rather than cash basis for the smallest)? | Accrual — needed for invoices and AR/AP |
| AQ2 | No depreciation or stock tracking in MVP; accountant adjusts at year-end via 1200/5900 and 1590/6800? | Yes; auto depreciation in v1.1 |
| AQ3 | Loan interest in Operating cash flow? | Yes (simpler; MPERS allows it) |
| AQ4 | Sdn Bhd: owner money in/out through 2200 Amount Due to Director? | Yes, with the director warning |
| AQ5 | Service tax summary on payment-received basis? | Show both columns until confirmed |
| AQ6 | Opening balances of an existing business through 3950, cleared by accountant? | Yes |
| AQ7 | Template accounts and translations — anything missing or misleading? | Review §3 and §4.4 |

---

## 11. Sources (Phase 2 research, 2026-12-11)

e-Invoice:
- [LHDN Raises e-Invoice Exemption to RM3 Million (v4.8) — jomeinvoice.my](https://jomeinvoice.my/article/lhdn-e-invoice-general-guideline-v4-8-rm3-million-exemption/)
- [Malaysia raises e-Invoice exemption threshold to MYR 3 million — VATupdate](https://www.vatupdate.com/2026/09/08/malaysia-raises-e-invoice-exemption-threshold-to-myr-3-million/)
- [Malaysia raises the e-Invoice exemption threshold from RM1 million to RM3 million — lookuptax](https://lookuptax.com/tax-changes/malaysia/einvoice-exemption-threshold-3m-2026)
- [IRBM raises the e-invoice exemption threshold to RM3 million, but group companies stay in scope — Global Indirect Tax Management](https://globalindirecttaxmanagement.com/country-updates/malaysia/malaysia-irbm-raises-the-e-invoice-exemption-threshold-to-rm3-million-but-group-companies-stay-in-scope)
- [LHDN e-Invoice in 2026: where the phases actually landed — zynteiro](https://zynteiro.com/insights/lhdn-einvoice-myinvois-odoo/)
- [LHDN e-Invoice Update January 2026 — jomeinvoice.my](https://jomeinvoice.my/article/lhdn-e-invoice-implementation-update-2026/)

SST:
- [2026/2027 Malaysian Tax Booklet — Service Tax, PwC](https://www.pwc.com/my/en/publications/mtb/service-tax.html)
- [SST rate facts for Malaysian businesses 2026 — 3E CPA](https://www.3ecpa.com.my/infographics/8-sst-rate-filing-facts-malaysian-businesses-know-2026/)
- [Malaysia: changes made to Sales and Service Tax — BDO](https://www.bdo.global/en-gb/insights/tax/indirect-tax/malaysia-changes-made-to-sales-and-service-tax)

**Still to confirm from official sources before launch:** the e-Invoice exemption threshold and its effective date (LHDN General Guideline on hasil.gov.my), and the service tax registration threshold for F&B (secondary sources say RM1.5 million; most other services RM500,000).

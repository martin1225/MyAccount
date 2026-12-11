# MyAccount — Data Design (Phase 3)

| | |
|---|---|
| **Status** | Draft v0.1 — DQ1–DQ4 accepted 2026-12-11 |
| **Last updated** | 2026-12-11 |
| **Depends on** | [PRD.md](PRD.md) v0.4 · [ACCOUNTING_DESIGN.md](ACCOUNTING_DESIGN.md) v0.1 |
| **Next phase** | Phase 4 — UX → [UX_DESIGN.md](UX_DESIGN.md) |

This document defines how MyAccount stores its data in the Owner's Google Drive: which files exist, who can open them, the tabs and columns of each file, how records are identified, and how staff entries are locked into the Main Books.

---

## 1. Design principles

| # | Principle | Why |
|---|---|---|
| D1 | **Transactions are append-only.** Journals, journal lines, documents and allocations are only ever added, never edited or deleted. A void is a new reversing journal (ACCOUNTING_DESIGN P3). | Audit trail by design; fast incremental reads (only new rows); no edit conflicts between devices. |
| D2 | **Master data is edited in place**, and every change is written to a log tab. | Contacts, products, accounts and settings need editing. |
| D3 | **IDs are created on the phone**, never by a central counter: a 26-character ULID (time-sortable, globally unique). | No server to hand out IDs; works offline. |
| D4 | **Columns are found by header name**, not position. Row 1 is always the header. | New columns can be added in later versions without breaking older data. |
| D5 | **Amounts in sen** (whole numbers), **dates** as `YYYY-MM-DD` (Malaysia time), **timestamps** as ISO UTC (`2026-12-15T03:20:11Z`), booleans as `TRUE` / `FALSE`. | No rounding errors, unambiguous. |
| D6 | **One writer per file area.** The Owner's phone writes the Main Books; each staff member writes only their own Inbox. Only the shared Lists has several writers. | Avoids two people overwriting each other. |
| D7 | **Every file has a `Meta` tab** with `schema_version`. The app upgrades old files automatically. | Safe upgrades. |
| D8 | **Tabs are protected.** Tabs that the app writes show a warning if someone edits them by hand in Google Sheets. Tabs that only the Owner may change are locked to the Owner. | Prevents accidental damage. |
| D9 | **The phone keeps a local copy** (browser storage) and only reads what changed. | Speed; lower Google quota use. |

---

## 2. Files in the Owner's Google Drive

```
My Drive/
└── MyAccount – Aisyah Bakes/                 (folder — NOT shared as a whole)
    ├── MyAccount – Main Books                 (Google Sheet)
    ├── MyAccount – Lists                      (Google Sheet)
    ├── MyAccount – Inbox – Siti               (Google Sheet, one per staff member)
    ├── MyAccount – Inbox – Ah Kow
    ├── myaccount-private.json                 (Owner's private settings)
    └── Attachments/                           (folder)
        ├── Owner/
        ├── Siti/
        └── Ah Kow/
```

- All files are created by the Owner's phone during setup or when a staff member is invited, so the **Owner owns everything**.
- Files are shared **one by one**; the main folder is never shared, so sharing one file never exposes the others.
- `myaccount-private.json` holds the Owner's Smart Scan key (PRD D-21). It is **never shared**.

### 2.1 Who can open what

| File / folder | Owner | Staff | Accountant |
|---|---|---|---|
| Main Books | Edit | — | View |
| Lists | Edit | Edit (some tabs locked to Owner, §4) | View |
| Inbox – *own* | Edit | Edit | View |
| Inbox – *other staff* | Edit | — | View |
| myaccount-private.json | Edit | — | — |
| Attachments / Owner | Edit | — | View |
| Attachments / *own staff folder* | Edit | Edit | View |

Removing a user: the Owner's app removes their access to every file and marks them `removed` in `Users`. Their entries stay in the books.

---

## 3. Main Books (Owner only)

### 3.1 Tabs

| Tab | Type | Purpose |
|---|---|---|
| `Meta` | key / value | File information |
| `Users` | master | Who has access, their role and number series |
| `Journals` | append-only | One row per transaction (header) |
| `JournalLines` | append-only | Debit / credit lines of each journal |
| `Documents` | append-only | Issued documents (QT, DO, INV, CS, OR, CN) and recorded supplier bills (BILL) |
| `DocumentLines` | append-only | Item lines of each document |
| `Allocations` | append-only | Which payment settles which invoice or bill, and how much |
| `MonthLocks` | append-only | Locked months (v1.1, period lock) |
| `Log` | append-only | Audit log of everything that is not a transaction row |

### 3.2 `Meta`

| key | example |
|---|---|
| `schema_version` | `1` |
| `file_role` | `main_books` |
| `company_id` | `01JF3Q…` (ULID) |
| `lists_file_id` | Drive file ID of Lists |
| `attachments_folder_id` | Drive folder ID |
| `created_at` | `2026-12-01T02:00:00Z` |
| `last_lock_at` | when the Owner's app last locked staff entries |

### 3.3 `Users`

| Column | Example | Notes |
|---|---|---|
| `user_id` | `01JF3R…` | ULID |
| `name` | Siti | |
| `email` | (Google email) | Used for sharing |
| `role` | `owner` / `staff` / `accountant` | |
| `series_slot` | `0`–`9` | 0 = Owner (0001–0999), 1 = Staff 1 (1001–1999)… Accountants have none |
| `inbox_file_id` | Drive file ID | Staff only |
| `attachments_folder_id` | Drive folder ID | Owner and staff |
| `status` | `active` / `removed` | |
| `invited_at`, `removed_at` | timestamps | |

A slot is never reused within the same month, so a removed staff member's numbers can't clash with a new one's.

### 3.4 `Journals`

| Column | Example | Notes |
|---|---|---|
| `journal_id` | `01JF5K…` | ULID |
| `date` | `2026-12-15` | Transaction date |
| `entry_type` | `E01` | ACCOUNTING_DESIGN §4.1 |
| `description` | Shopee payout 1–14 Dec | |
| `contact_id` | ULID or blank | Customer / supplier |
| `document_id` | ULID or blank | Linked document, if any |
| `reverses_journal_id` | ULID or blank | Set only on a void (reversal) |
| `source` | `owner` or `inbox:<user_id>` | Where the entry was created |
| `created_by` | user_id | |
| `created_at` | timestamp | |
| `locked_at` | timestamp | For staff entries: when locked into the Main Books |
| `attachment_ids` | Drive file IDs, comma-separated | Receipt photos, PDFs |
| `scan_method` | `none` / `basic` / `smart` | |
| `einvoice_uin` | blank or UIN | From a supplier's e-Invoice (ACCOUNTING_DESIGN §6) |

A journal is **void** if another journal has `reverses_journal_id` = its ID. Nothing in the original row changes.

### 3.5 `JournalLines`

| Column | Example | Notes |
|---|---|---|
| `line_id` | ULID | |
| `journal_id` | ULID | |
| `line_no` | `1` | Order within the journal |
| `account_code` | `1010` | |
| `debit_sen` | `68000` | Exactly one of debit / credit is > 0 |
| `credit_sen` | `0` | |
| `contact_id` | ULID or blank | Required on 1100 / 2000 lines |
| `memo` | | Optional |

Rule checked on every save and every load: for each `journal_id`, Σ`debit_sen` = Σ`credit_sen`.

### 3.6 `Documents`

| Column | Example | Notes |
|---|---|---|
| `document_id` | ULID | |
| `doc_type` | `QT` `DO` `INV` `CS` `OR` `CN` `BILL` | `BILL` = a supplier's bill we received (E07), for "Who I owe" |
| `doc_number` | `INV-2612-1003` | Our number; for `BILL`, blank |
| `supplier_ref` | | For `BILL`: the supplier's own invoice number |
| `doc_date` | `2026-12-10` | |
| `due_date` | `2027-01-09` | INV and BILL |
| `contact_id` | ULID | |
| `subtotal_sen`, `discount_sen`, `tax_sen`, `rounding_sen`, `total_sen` | | |
| `journal_id` | ULID or blank | Blank for QT and DO (no accounting effect) |
| `converted_from_id` | ULID or blank | e.g. the DO this invoice came from |
| `language` | `en` / `ms` / `zh` | Language the PDF was printed in |
| `pdf_file_id` | Drive file ID | Saved PDF |
| `notes` | | Printed notes |
| `created_by`, `created_at`, `locked_at`, `source` | | Same as Journals |

A document is **void** when its journal is void (or, for QT / DO, when a `void` row exists in `Log`).

### 3.7 `DocumentLines`

| Column | Notes |
|---|---|
| `line_id`, `document_id`, `line_no` | |
| `product_id` | ULID or blank (free-text line) |
| `description` | Printed text |
| `qty` | Decimal, e.g. `2.5` |
| `unit_price_sen` | |
| `discount_sen` | |
| `taxable` | `TRUE` / `FALSE` |
| `tax_rate_bp` | Basis points: `600` = 6% |
| `tax_sen` | |
| `amount_sen` | Line total before tax |
| `account_code` | Sales / cost account for this line |

### 3.8 `Allocations`

| Column | Notes |
|---|---|
| `allocation_id` | ULID |
| `payment_journal_id` | The E03 / E08 journal |
| `document_id` | The INV or BILL being paid |
| `amount_sen` | Part of the payment applied to it |
| `created_at`, `created_by` | |

Outstanding on an invoice = `total_sen` − Σ allocations (excluding voided payments).

### 3.9 `Log`

| Column | Example |
|---|---|
| `log_id` | ULID |
| `at` | timestamp |
| `user_id` | who |
| `action` | `lock`, `reject`, `void_document`, `user_invite`, `user_remove`, `setting_change`, `repair` |
| `entity`, `entity_id` | what it applies to |
| `details` | short JSON, e.g. `{"locked":5,"rejected":0}` |

---

## 4. Lists (shared with staff; no money figures)

| Tab | Who can edit | Purpose |
|---|---|---|
| `Meta` | Owner | `schema_version`, `file_role = lists` |
| `Company` | **Owner only** (locked) | Business profile printed on documents |
| `Settings` | **Owner only** (locked) | Document and tax settings |
| `Accounts` | **Owner only** (locked) | Chart of accounts |
| `Contacts` | Owner + staff | Customers and suppliers |
| `Products` | Owner + staff | Products and services |
| `SupplierMemory` | Owner + staff | Last account used per supplier (for suggestions) |
| `Log` | Owner + staff (append) | Who changed which list item |

"Owner only (locked)" uses a Google Sheets **protected range limited to the Owner**, so Google enforces it, not just the app.

### 4.1 `Company` (key / value)
`name`, `structure` (`sole` / `sdn`), `template` (`fnb` / `home`), `ssm_no`, `tin`, `address_1..3`, `postcode`, `city`, `state`, `phone`, `email`, `logo_file_id`, `fy_start_month` (1–12), `sst_registered`, `sst_no`, `einvoice_enabled`, `msic_code`, `business_activity`.

### 4.2 `Settings` (key / value)
`doc_prefix_QT`, `doc_prefix_DO`, `doc_prefix_INV`, `doc_prefix_CS`, `doc_prefix_OR`, `doc_prefix_CN`, `payment_terms_days`, `doc_language`, `doc_notes`, `bank_details`, `sst_service_rate_bp`, `prices_include_sst`, `cash_rounding` (`TRUE`), `fixed_asset_threshold_sen` (`100000`).

### 4.3 `Accounts`

| Column | Example |
|---|---|
| `code` | `4030` |
| `name_en`, `name_ms`, `name_zh` | Delivery Platform Sales / Jualan Platform Penghantaran / 外卖平台销售 |
| `class` | `asset` `liability` `equity` `revenue` `cost` `expense` |
| `cf_group` | `op` `inv` `fin` `money` `none` |
| `is_money` | `TRUE` for 1000–1099 |
| `is_system` | `TRUE` for ⚙ accounts |
| `hidden` | `FALSE` |
| `sort` | Display order |

### 4.4 `Contacts`

| Column | Notes |
|---|---|
| `contact_id` | ULID |
| `kind` | `customer` / `supplier` / `both` |
| `name`, `phone`, `email`, `address` | |
| `tin`, `id_or_brn`, `sst_no` | For e-Invoice (when enabled) |
| `payment_terms_days` | Overrides default |
| `default_account_code` | e.g. a supplier usually → 5000 |
| `hidden` | |
| `created_by`, `created_at`, `updated_by`, `updated_at` | |

### 4.5 `Products`

| Column | Notes |
|---|---|
| `product_id` | ULID |
| `name`, `unit` | e.g. "Chocolate cake (1 kg)", "pcs" |
| `price_sen` | Default selling price |
| `taxable` | |
| `sales_account_code` | e.g. 4000 |
| `hidden`, `created_*`, `updated_*` | |

### 4.6 `SupplierMemory`

| Column | Notes |
|---|---|
| `supplier_key` | Normalised supplier name (lower-case, no punctuation), e.g. `tesco extra` |
| `contact_id` | If matched to a contact |
| `entry_type`, `account_code` | Last choice |
| `updated_at`, `updated_by` | |

---

## 5. Staff Inbox (one per staff member)

### 5.1 Tabs
`Meta`, `Journals`, `JournalLines`, `Documents`, `DocumentLines`, `Allocations`, `Log` — **same columns as the Main Books**, plus these columns on `Journals` and `Documents`:

| Extra column | Values | Notes |
|---|---|---|
| `status` | `pending` / `locked` / `rejected` | |
| `updated_at` | timestamp | Last correction by the staff member |
| `reject_reason` | text | Shown to the staff member |

`Meta` (locked to the Owner): `schema_version`, `file_role = inbox`, `user_id`, `series_slot`, `role`.

### 5.2 Rules
- Staff may **correct their own `pending` entries** (the only exception to D1, because nothing is locked yet). Each correction is logged in the Inbox `Log`.
- **Payments received by staff** (E03): the staff member picks the customer and amount, and optionally the invoice. If no invoice is picked, the Owner's app allocates the payment to that customer's **oldest unpaid invoice** when locking. Staff cannot see other people's invoices.

---

## 6. Locking staff entries into the Main Books

Runs automatically on the **Owner's phone** whenever the app opens (and on pull-to-refresh).

```
For each active staff Inbox:
 1. Read rows with status = pending.
 2. Check each entry:
      - debits = credits
      - accounts exist and are not hidden
      - document number lies in that staff member's series and is not already used
      - contact / product IDs exist
 3. Valid entries → append to the Main Books with the SAME IDs,
      source = inbox:<user_id>, locked_at = now. Allocate unallocated payments (§5.2).
 4. Mark them status = locked in the Inbox. Protect those rows (Owner-only).
 5. Invalid entries → status = rejected + reason; Home shows "1 staff entry needs your attention".
 6. Write one Log row: {"locked": n, "rejected": m}.
```

**Safety rules**
- **Idempotent:** if the app stops between steps 3 and 4, the next run skips IDs already in the Main Books. An entry can never be copied twice.
- **Main Books wins:** once an ID exists in the Main Books, any later change to that row in an Inbox is ignored, and the app logs a warning "Staff entry changed after locking".

### 6.1 How reports combine the files (live view)
```
All journals = Main Books.Journals
             + every Inbox.Journals where status = pending
               and journal_id not already in Main Books
```
The same rule applies to lines, documents and allocations. Owner and Accountant therefore see staff entries the moment they are saved (PRD §11.2).

---

## 7. Document numbers

- Format `PREFIX-YYMM-####` (PRD §8.1). `####` = series start + running number: slot 0 → 0001–0999, slot 1 → 1001–1999 …
- **Next number** = highest number already used in **this person's own file** for that prefix and month, + 1. Owner → Main Books; staff → own Inbox.
- No other person ever writes in the same series, so no coordination is needed.
- **Same person on two phones at the same moment:** the app saves the document, re-reads its own tab, and if it finds a duplicate number, takes the next free one before generating the PDF. The lock step (§6) double-checks and rejects any remaining duplicate.
- At 999 in a month, the app blocks new documents of that type for that person and explains why (ACCOUNTING_DESIGN: daily sales as one Cash Sale).

---

## 8. Private settings and phone storage

### 8.1 `myaccount-private.json` (Owner only)
```json
{
  "schema_version": 1,
  "smart_scan": {
    "provider": "gemini",
    "api_key": "<owner's key>",
    "enabled": true,
    "free_tier_notice_accepted_at": "2026-12-02T08:11:00Z"
  }
}
```

### 8.2 On each phone (browser storage)
| Item | Notes |
|---|---|
| Cached copy of the files this user can open | Only changed rows are re-read (§9) |
| File IDs (Main Books / Lists / own Inbox) | Saved at setup / invite |
| App PIN | Stored as a salted hash |
| Smart Scan key | Owner's phone only, loaded from the private file; cleared on log-out |
| Drafts | Unsaved documents and entries |

---

## 9. Reading and syncing (outline — details in Phase 5)

- Check each file's **last-modified time** in Google Drive; re-read only files that changed.
- For append-only tabs, read only **rows after the last row already cached**.
- Master-data tabs (Lists) are small; re-read whole tabs when the file changed.
- All writes are **batched** (one request per save).

---

## 10. Capacity

Google Sheets allows up to **10 million cells per spreadsheet**.

| Busy F&B example, per year | Rows | Columns | Cells |
|---|---:|---:|---:|
| Journals (≈ 10 a day) | 3,650 | 14 | 51,100 |
| JournalLines (≈ 3 per journal) | 10,950 | 8 | 87,600 |
| Documents + lines | ≈ 4,000 | ≈ 15 | 60,000 |
| **Total** | | | **≈ 200,000 (2% of the limit)** |

Cell limits are not a concern for many years. Phone performance with very large tabs is the real limit; incremental reads (§9) handle it. A yearly archive file can be added later if needed (Later).

---

## 11. Example — Aisyah's Shopee payout on 15 Dec (ACCOUNTING_DESIGN §8)

**Journals**

| journal_id | date | entry_type | description | source | created_by |
|---|---|---|---|---|---|
| 01JF5K… | 2026-12-15 | E01 | Shopee payout 1–14 Dec | owner | 01JF3Q… |

**JournalLines**

| line_id | journal_id | line_no | account_code | debit_sen | credit_sen |
|---|---|---|---|---:|---:|
| 01JF5M… | 01JF5K… | 1 | 1010 | 68000 | 0 |
| 01JF5N… | 01JF5K… | 2 | 6200 | 12000 | 0 |
| 01JF5P… | 01JF5K… | 3 | 4020 | 0 | 80000 |

Check: 68,000 + 12,000 = 80,000 ✓

**Café invoice (10 Dec) and partial payment (20 Dec)**

| Tab | Key fields |
|---|---|
| Documents | `INV-2612-0001`, contact = Café Seri, total_sen = 120000, due 2027-01-09, journal = 01JF4X… |
| Journals | 01JF6A…, E03, 2026-12-20 |
| JournalLines | 1010 Dr 70000 · 1100 Cr 70000 (contact = Café Seri) |
| Allocations | payment 01JF6A… → INV-2612-0001, amount_sen = 70000 |

Outstanding on INV-2612-0001 = 120,000 − 70,000 = **50,000 sen (RM500)** → "Not yet due" in Who owes me.

---

## 12. Questions to confirm

| # | Question | Proposal |
|---|---|---|
| DQ1 | When staff record a customer payment without picking an invoice, allocate it to the customer's **oldest unpaid invoice** automatically? | Yes |
| DQ2 | Record supplier bills (E07) as `BILL` documents, so "Who I owe" can show each bill with its due date? | Yes |
| DQ3 | Voiding a Quotation or DO (no accounting effect) is recorded only in the `Log`? | Yes |
| DQ4 | Staff can still see their own locked entries (read-only) in the app, as their history? | Yes |

## 13. Left for Phase 5 (architecture)
- Whether a staff member's phone can open the Owner-created files directly or needs one tap in Google's file picker.
- Exact sync protocol and Google API call budget per screen.
- ULID generation and clock-skew handling on phones.
- Repair tool for direct Sheet edits ("Your books don't balance — tap to repair").

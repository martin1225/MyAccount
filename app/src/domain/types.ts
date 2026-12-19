// Row types — one per tab (DATA_DESIGN §3–§5). Amounts in sen, dates YYYY-MM-DD.

export type Lang = "en" | "ms" | "zh";
export type Role = "owner" | "staff" | "accountant";
export type Structure = "sole" | "sdn";
export type Template = "fnb" | "home";
export type AccountClass = "asset" | "liability" | "equity" | "revenue" | "cost" | "expense";
export type CfGroup = "op" | "inv" | "fin" | "money" | "none";
export type DocType = "QT" | "DO" | "INV" | "CS" | "OR" | "CN" | "BILL";
export type EntryType =
  | "E00" | "E01" | "E02" | "E03" | "E04" | "E05" | "E06" | "E07" | "E08"
  | "E09" | "E10" | "E11" | "E12" | "E13" | "E14" | "E15" | "E16" | "E17";
export type InboxStatus = "pending" | "locked" | "rejected";

export interface Account {
  code: string;
  name_en: string;
  name_ms: string;
  name_zh: string;
  class: AccountClass;
  cf_group: CfGroup;
  is_money: boolean;
  is_system: boolean;
  hidden: boolean;
  sort: number;
}

export interface Journal {
  journal_id: string;
  date: string;
  entry_type: EntryType;
  description: string;
  contact_id: string;
  document_id: string;
  reverses_journal_id: string;
  source: string; // "owner" | "inbox:<user_id>"
  created_by: string;
  created_at: string;
  locked_at: string;
  attachment_ids: string;
  scan_method: "none" | "basic" | "smart";
  einvoice_uin: string;
  // Inbox only
  status?: InboxStatus;
  updated_at?: string;
  reject_reason?: string;
}

export interface JournalLine {
  line_id: string;
  journal_id: string;
  line_no: number;
  account_code: string;
  debit_sen: number;
  credit_sen: number;
  contact_id: string;
  memo: string;
}

export interface Document {
  document_id: string;
  doc_type: DocType;
  doc_number: string;
  supplier_ref: string;
  doc_date: string;
  due_date: string;
  contact_id: string;
  subtotal_sen: number;
  discount_sen: number;
  tax_sen: number;
  rounding_sen: number;
  total_sen: number;
  journal_id: string;
  converted_from_id: string;
  language: Lang;
  pdf_file_id: string;
  notes: string;
  created_by: string;
  created_at: string;
  locked_at: string;
  source: string;
  status?: InboxStatus;
  updated_at?: string;
  reject_reason?: string;
}

export interface DocumentLine {
  line_id: string;
  document_id: string;
  line_no: number;
  product_id: string;
  description: string;
  qty: number;
  unit_price_sen: number;
  discount_sen: number;
  taxable: boolean;
  tax_rate_bp: number;
  tax_sen: number;
  amount_sen: number;
  account_code: string;
}

export interface Allocation {
  allocation_id: string;
  payment_journal_id: string;
  document_id: string;
  amount_sen: number;
  created_at: string;
  created_by: string;
  status?: InboxStatus;
}

export interface LogRow {
  log_id: string;
  at: string;
  user_id: string;
  action: string;
  entity: string;
  entity_id: string;
  details: string;
}

export interface User {
  user_id: string;
  name: string;
  email: string;
  role: Role;
  series_slot: number | "";
  inbox_file_id: string;
  attachments_folder_id: string;
  status: "active" | "removed";
  invited_at: string;
  removed_at: string;
}

export interface Contact {
  contact_id: string;
  kind: "customer" | "supplier" | "both";
  name: string;
  phone: string;
  email: string;
  address: string;
  tin: string;
  id_or_brn: string;
  sst_no: string;
  payment_terms_days: number | "";
  default_account_code: string;
  hidden: boolean;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

export interface Product {
  product_id: string;
  name: string;
  unit: string;
  price_sen: number;
  taxable: boolean;
  sales_account_code: string;
  hidden: boolean;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

export interface SupplierMemory {
  supplier_key: string;
  contact_id: string;
  entry_type: string;
  account_code: string;
  updated_at: string;
  updated_by: string;
}

export interface Company {
  name: string;
  structure: Structure;
  template: Template;
  ssm_no: string;
  tin: string;
  address_1: string;
  address_2: string;
  address_3: string;
  postcode: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  logo_file_id: string;
  fy_start_month: number;
  sst_registered: boolean;
  sst_no: string;
  einvoice_enabled: boolean;
  msic_code: string;
  business_activity: string;
  owner_email: string;
  start_date: string;
}

export interface Settings {
  doc_prefix_QT: string;
  doc_prefix_DO: string;
  doc_prefix_INV: string;
  doc_prefix_CS: string;
  doc_prefix_OR: string;
  doc_prefix_CN: string;
  payment_terms_days: number;
  doc_language: Lang;
  doc_notes: string;
  bank_details: string;
  sst_service_rate_bp: number;
  prices_include_sst: boolean;
  cash_rounding: boolean;
  fixed_asset_threshold_sen: number;
}

/** Everything the app holds for one company (the live view). */
export interface Books {
  company: Company;
  settings: Settings;
  accounts: Account[];
  contacts: Contact[];
  products: Product[];
  supplierMemory: SupplierMemory[];
  users: User[];
  journals: Journal[];
  lines: JournalLine[];
  documents: Document[];
  docLines: DocumentLine[];
  allocations: Allocation[];
  log: LogRow[];
}

/** New transaction rows to append in one atomic save. */
export interface Batch {
  journals: Journal[];
  lines: JournalLine[];
  documents: Document[];
  docLines: DocumentLine[];
  allocations: Allocation[];
  log: LogRow[];
}

export function emptyBatch(): Batch {
  return { journals: [], lines: [], documents: [], docLines: [], allocations: [], log: [] };
}

// Chart of accounts templates (ACCOUNTING_DESIGN §3).
import type { Account, AccountClass, CfGroup, Structure, Template } from "./types";

type Tpl = "both" | "fnb" | "home";
type Struct = "both" | "sole" | "sdn";
// code, en, ms, zh, template, cf, system?, structure?
type Row = [string, string, string, string, Tpl, CfGroup, boolean?, Struct?];

const ROWS: Row[] = [
  // Assets
  ["1000", "Cash in Hand", "Tunai di Tangan", "库存现金", "both", "money", true],
  ["1010", "Bank Account", "Akaun Bank", "银行账户", "both", "money"],
  ["1030", "E-Wallet", "E-Dompet", "电子钱包", "both", "money"],
  ["1040", "Petty Cash", "Tunai Runcit", "零用现金", "fnb", "money"],
  ["1100", "Trade Receivables", "Penghutang Perdagangan", "应收账款", "both", "op", true],
  ["1150", "Deposits & Prepayments", "Deposit dan Bayaran Pendahuluan", "押金及预付款项", "both", "op"],
  ["1160", "Other Receivables", "Penghutang Lain", "其他应收款", "both", "op"],
  ["1200", "Stock (accountant use)", "Stok", "存货", "both", "op", true],
  ["1500", "Furniture & Fittings", "Perabot dan Lekapan", "家具及装置", "both", "inv"],
  ["1510", "Kitchen Equipment", "Peralatan Dapur", "厨房设备", "fnb", "inv"],
  ["1511", "Equipment & Machines", "Peralatan dan Mesin", "设备及机器", "home", "inv"],
  ["1520", "Computers & Phones", "Komputer dan Telefon", "电脑及手机", "both", "inv"],
  ["1530", "Motor Vehicles", "Kenderaan Bermotor", "汽车", "both", "inv"],
  ["1540", "Renovation", "Pengubahsuaian", "装修", "fnb", "inv"],
  ["1590", "Accumulated Depreciation", "Susut Nilai Terkumpul", "累计折旧", "both", "inv", true],
  // Liabilities
  ["2000", "Trade Payables", "Pemiutang Perdagangan", "应付账款", "both", "op", true],
  ["2050", "Other Payables & Accruals", "Pemiutang Lain dan Akruan", "其他应付款及应计费用", "both", "op"],
  ["2100", "SST Payable", "SST Perlu Dibayar", "应付销售与服务税", "both", "op", true],
  ["2150", "Customer Deposits Received", "Deposit Pelanggan", "客户订金", "both", "op", true],
  ["2200", "Amount Due to Director", "Amaun Terhutang kepada Pengarah", "应付董事款项", "both", "fin", true, "sdn"],
  ["2500", "Loan", "Pinjaman", "贷款", "both", "fin"],
  // Equity
  ["3000", "Owner's Capital", "Modal Pemilik", "业主资本", "both", "fin", true, "sole"],
  ["3100", "Drawings", "Ambilan", "业主提款", "both", "fin", true, "sole"],
  ["3000", "Share Capital", "Modal Saham", "股本", "both", "fin", true, "sdn"],
  ["3900", "Accumulated Profit", "Keuntungan Terkumpul", "累计利润", "both", "none", true, "sole"],
  ["3900", "Retained Earnings", "Pendapatan Tertahan", "保留盈余", "both", "none", true, "sdn"],
  ["3950", "Opening Balance", "Baki Pembukaan", "期初余额", "both", "fin", true],
  // Revenue
  ["4000", "Food Sales", "Jualan Makanan", "食品销售", "fnb", "op"],
  ["4010", "Beverage Sales", "Jualan Minuman", "饮料销售", "fnb", "op"],
  ["4020", "Catering & Event Sales", "Jualan Katering dan Majlis", "餐饮承办收入", "fnb", "op"],
  ["4030", "Delivery Platform Sales", "Jualan Platform Penghantaran", "外卖平台销售", "fnb", "op"],
  ["4040", "Service Charge", "Caj Perkhidmatan", "服务费收入", "fnb", "op"],
  ["4000", "Product Sales", "Jualan Produk", "产品销售", "home", "op"],
  ["4010", "Service Income", "Pendapatan Perkhidmatan", "服务收入", "home", "op"],
  ["4020", "Online Marketplace Sales", "Jualan Pasaran Dalam Talian", "网店平台销售", "home", "op"],
  ["4800", "Discounts Given", "Diskaun Diberi", "销售折扣", "both", "op", true],
  ["4900", "Other Income", "Pendapatan Lain", "其他收入", "both", "op"],
  ["4950", "Rounding Adjustment", "Pelarasan Pembundaran", "四舍五入调整", "both", "op", true],
  // Cost of sales
  ["5000", "Food Ingredients", "Bahan Mentah Makanan", "食材", "fnb", "op"],
  ["5010", "Beverage Ingredients", "Bahan Minuman", "饮料原料", "fnb", "op"],
  ["5020", "Packaging & Takeaway Containers", "Pembungkusan dan Bekas Bungkus", "包装及外带容器", "fnb", "op"],
  ["5000", "Raw Materials", "Bahan Mentah", "原材料", "home", "op"],
  ["5010", "Goods Bought for Resale", "Barang Dibeli untuk Dijual Semula", "转售商品采购", "home", "op"],
  ["5020", "Packaging", "Pembungkusan", "包装材料", "home", "op"],
  ["5900", "Stock Adjustment (accountant use)", "Pelarasan Stok", "存货调整", "both", "none", true],
  // Expenses
  ["6000", "Rent", "Sewa", "租金", "both", "op"],
  ["6010", "Electricity & Water", "Elektrik dan Air", "水电费", "both", "op"],
  ["6020", "Cooking Gas", "Gas Memasak", "煮食燃气", "fnb", "op"],
  ["6030", "Internet & Phone", "Internet dan Telefon", "网络及电话费", "both", "op"],
  ["6100", "Salaries & Wages", "Gaji dan Upah", "薪金及工资", "both", "op"],
  ["6110", "EPF, SOCSO & EIS (Employer)", "KWSP, PERKESO dan SIP (Majikan)", "公积金、社险及就业保险（雇主）", "both", "op"],
  ["6120", "Staff Meals & Welfare", "Makan dan Kebajikan Pekerja", "员工膳食及福利", "fnb", "op"],
  ["6200", "Platform & Payment Fees", "Caj Platform dan Pembayaran", "平台及支付手续费", "both", "op"],
  ["6210", "Bank Charges", "Caj Bank", "银行手续费", "both", "op"],
  ["6300", "Advertising & Marketing", "Pengiklanan dan Pemasaran", "广告及营销", "both", "op"],
  ["6400", "Delivery & Postage", "Penghantaran dan Pos", "运送及邮费", "both", "op"],
  ["6410", "Transport & Travel", "Pengangkutan dan Perjalanan", "交通及差旅", "both", "op"],
  ["6500", "Repairs & Maintenance", "Pembaikan dan Penyelenggaraan", "维修保养", "both", "op"],
  ["6510", "Cleaning & Pest Control", "Pembersihan dan Kawalan Perosak", "清洁及除虫", "fnb", "op"],
  ["6520", "Kitchen Supplies & Small Utensils", "Bekalan Dapur dan Perkakas Kecil", "厨房用品及小器具", "fnb", "op"],
  ["6530", "Small Tools & Equipment", "Alatan dan Peralatan Kecil", "小型工具及设备", "home", "op"],
  ["6600", "Licences, Permits & Fees", "Lesen, Permit dan Yuran", "执照、准证及规费", "both", "op"],
  ["6610", "Professional Fees", "Yuran Profesional", "专业服务费", "both", "op"],
  ["6620", "Insurance", "Insurans", "保险", "both", "op"],
  ["6700", "Software & Subscriptions", "Perisian dan Langganan", "软件及订阅", "both", "op"],
  ["6710", "Office Supplies & Stationery", "Bekalan Pejabat dan Alat Tulis", "办公用品及文具", "both", "op"],
  ["6800", "Depreciation (accountant use)", "Susut Nilai", "折旧", "both", "none", true],
  ["6900", "Loan Interest", "Faedah Pinjaman", "贷款利息", "both", "op", true],
  ["6990", "Miscellaneous", "Pelbagai", "杂项", "both", "op"],
  ["6999", "Uncategorised", "Belum Dikategorikan", "未分类", "both", "op", true],
];

export function classOf(code: string): AccountClass {
  const d = code[0];
  if (d === "1") return "asset";
  if (d === "2") return "liability";
  if (d === "3") return "equity";
  if (d === "4") return "revenue";
  if (d === "5") return "cost";
  return "expense";
}

export function isMoneyCode(code: string): boolean {
  return code >= "1000" && code <= "1099";
}

export function templateAccounts(template: Template, structure: Structure): Account[] {
  const out: Account[] = [];
  ROWS.forEach(([code, en, ms, zh, tpl, cf, system, struct], i) => {
    if (tpl !== "both" && tpl !== template) return;
    if (struct && struct !== "both" && struct !== structure) return;
    out.push({
      code,
      name_en: en,
      name_ms: ms,
      name_zh: zh,
      class: classOf(code),
      cf_group: cf,
      is_money: isMoneyCode(code),
      is_system: Boolean(system),
      hidden: false,
      sort: i,
    });
  });
  return out;
}

/** Normal balance sign: +1 for debit-normal accounts, -1 for credit-normal. */
export function normalSign(code: string): 1 | -1 {
  const c = classOf(code);
  if (code === "1590") return -1;
  if (code === "3100") return 1;
  return c === "asset" || c === "cost" || c === "expense" ? 1 : -1;
}

/** Next free code within a range, for "Add an account". */
export function nextFreeCode(accounts: Account[], from: string, to: string): string | null {
  const used = new Set(accounts.map((a) => a.code));
  for (let n = Number(from); n <= Number(to); n++) {
    const c = String(n);
    if (!used.has(c)) return c;
  }
  return null;
}

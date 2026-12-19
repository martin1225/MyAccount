import type { Company, Lang, Settings, Template } from "../domain/types";

export function defaultCompany(): Company {
  return {
    name: "",
    structure: "sole",
    template: "home",
    ssm_no: "",
    tin: "",
    address_1: "",
    address_2: "",
    address_3: "",
    postcode: "",
    city: "",
    state: "",
    phone: "",
    email: "",
    logo_file_id: "",
    fy_start_month: 1,
    sst_registered: false,
    sst_no: "",
    einvoice_enabled: false,
    msic_code: "",
    business_activity: "",
    owner_email: "",
    start_date: "",
  };
}

export function defaultSettings(template: Template, lang: Lang = "en"): Settings {
  return {
    doc_prefix_QT: "QT",
    doc_prefix_DO: "DO",
    doc_prefix_INV: "INV",
    doc_prefix_CS: "CS",
    doc_prefix_OR: "OR",
    doc_prefix_CN: "CN",
    payment_terms_days: 30,
    doc_language: lang,
    doc_notes: "Thank you for your business.",
    bank_details: "",
    sst_service_rate_bp: template === "fnb" ? 600 : 800,
    prices_include_sst: false,
    cash_rounding: true,
    fixed_asset_threshold_sen: 100000,
  };
}

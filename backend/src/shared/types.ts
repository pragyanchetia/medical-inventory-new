export type MedicinesType = {
  batchId: string;
  batchNo: string;
  quantity: number;
  location: string;
  mrp: number;
  rate: number;
  gst: number;
  discount: number;
  total_amount: number;
  net_pricing?: number;
  expiry: string;
  batchToMedicine: {
    medicineId?: string;
    medicine_name: string;
    medicine_type?: string | null;
    pack: string;
    mfgBy: string;
    hsnCode?: string | null;
    mkdBy?: string | null;
    total_stock: number;
  };
};

export type MedicineInput = {
  medicineId?: string;
  medicine_name: string;
  medicine_type?: string | null;
  pack: string;
  mfgBy: string;
  hsnCode?: string | number | null;
  mkdBy?: string | null;
  batchNo: string;
  quantity: number;
  location: string;
  mrp: number;
  rate: number;
  gst: number;
  discount: number;
  expiry: string;
};

export type GetMedicines = {
  batchId: string;
  batchNo: string;
  expiry: string;
  memoNo?: string;
  quantity: number;
  availableStock?: number;
  location?: string;
  mrp: number;
  rate: number;
  discount: number;
  gst: number;
  total_amount: number;
  total_updated_amount: number;
  batchToMedicine: {
    medicineId?: string;
    medicine_type?: string | null;
    mkdBy?: string | null;
    total_stock?: number;
    medicine_name?: string;
    pack?: string;
    hsnCode?: string | null;
    mfgBy?: string;
  };
};

export type InvoiceMasterType = {
  invoiceMasterId?: string;
  invoice_date: string | Date;
  vendorMasterId: string;
  invoice_No: string;
  total_discount: number;
  total_gst: number;
  grand_total: number;
  added_stock: number;
  invoice_prices?: InvoicePricesType[];
  updatedAt?: Date | string;
};

export type VendorMasterType = {
  id?: string;
  vendorMasterId: string;
  vendor_name: string;
  address: string;
  phone_no: string;
  email?: string | null;
  dl_no: string;
  gstin: string;
  vendor_invoices: InvoiceMasterType[] | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

export type InvoicePricesType = {
  invoiceMasterId?: string;
  batchId?: string;
  medicine_name: string;
  medicine_type?: string | null;
  batchNo: string;
  quantity: number;
  mrp: number;
  rate: number;
  gst: number;
  discount: number;
  expiry: string;
  total_med_amount: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  invoicePriceToMaster: {
    invoice_date: string;
    invoice_No: string;
    gross_amount: number;
    total_discount: number;
    total_gst: number;
    grand_total: number;
    added_stock: number;
    invoiceToVendor: {
      vendor_name: string;
    };
  };
};

export type InvoiceEntry = {
  gross_amount: number;
  grand_total: number;
  total_discount: number;
  total_gst: number;
  vendor: string;
  invoice_No: string;
  invoice_date: string;
  vendorId?: string;
  invoice_details: InvoicePricesType[];
};

export type PaymentMethod = "CASH" | "UPI" | "CARD" | "CREDIT";
export type PaymentStatus = "PAID" | "PARTIAL" | "DUE";

export type MemoMasterType = {
  memoMasterId?: string;
  memoNo: string;
  patient_name: string;
  doctor_name: string;
  contact: string;
  diagnostics?: string | null;
  address?: string | null;
  transaction_id?: string | null;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  gross_amount: number;
  total_discount: number;
  total_gst: number;
  grand_total: number;
  total_quantity: number;
  memoDate: string;
  memo_prices?: MemoPricesType[];
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

export type MemoPricesType = {
  memoMasterId?: string;
  batchId?: string;
  medicine_name: string;
  batchNo: string;
  quantity: number;
  mrp: number;
  rate: number;
  gst: number;
  discount: number;
  total_price: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  memoPriceToMaster: {
    patient_name?: string;
    buyer_name?: string;
    address?: string | null;
    memoNo?: string;
    memoDate?: string;
    grand_total?: number;
  };
  expiry: string;
  pack: string;
  hsnCode?: string | null;
  hscCode?: string | null;
  mfgBy: string;
};

export type memoEditInput = {
  memoMasterId?: string;
  memoNo?: string;
  memoDate?: string;
  patient_name?: string;
  doctor_name?: string;
  address?: string | null;
  contact?: string;
  diagnostics?: string | null;
  transaction_id?: string | null;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  total_discount?: number;
  total_gst?: number;
  gross_amount?: number;
  grand_total?: number;
  total_quantity?: number;
  memo_prices?: memoPriceInput[];
};

export type memoPriceInput = {
  batchId?: string;
  memoNo?: string;
  medicine_name: string;
  batchNo: string;
  quantity: number;
  availableStock?: number;
  mrp: number;
  discount: number;
  rate: number;
  gst: number;
  total_price: number;
  expiry: string;
  pack: string;
  hsnCode?: string | null;
  mfgBy: string;
};

export type StockMovementRecord = {
  id: string;
  batchId: string;
  userId: string;
  type: string;
  quantityDelta: number;
  balanceAfter: number;
  referenceType?: string | null;
  referenceId?: string | null;
  note?: string | null;
  createdAt: Date | string;
};

export type UserRole = "admin" | "employer";

export type AuthUser = {
  userId: string;
  shopId?: string;
  loginId: string;
  name?: string | null;
  phone?: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

export type ShopDetails = {
  shopId: string;
  shop_name: string;
  owner_name: string;
  gstin: string;
  dl_no: string;
  address: string;
  primary_phone: string;
  alternate_phone?: string | null;
  email?: string | null;
};

export enum componentType {
  invoiceForm = "invoiceForm",
  memoForm = "memoForm",
  medicineForm = "medicineForm",
  vendorForm = "vendorForm",
  tables = "tables",
  employers = "employers",
}

export enum tableTypes {
  medicineTable = "medicineTable",
  vendorTable = "vendorTable",
  purchaseTable = "purchaseTable",
  sellsTable = "sellsTable",
  memos = "memos",
}

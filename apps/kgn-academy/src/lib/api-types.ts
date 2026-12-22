export interface StudentItem {
  id: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  academicSession: string;
  fatherName: string;
  motherName: string;
  phone: string;
  address: string;
  dateOfBirth: string;
  admissionDate: string;
  monthlyFee: number;
  openingBalance: number;
  status: string;
  photoUrl?: string;
}

export interface BillItem {
  id: string;
  billNumber: string;
  session: string;
  billDate: string;
  monthsLabel: string;
  monthsTotal: number;
  previousBalance: number;
  totalDue: number;
  billStatus: string;
  createdAt: string;
  notes: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  paid: number;
  pendingVerification: number;
  remaining: number;
  status: string;
}

export interface MonthAllocItem {
  billId: string;
  billNumber: string;
  month: string;
  monthOrder: number;
  session: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  feeDue: number;
  previousBalance: number;
  totalDue: number;
  paid: number;
  remaining: number;
  status: string;
}

export interface PaymentItem {
  id: string;
  receiptNumber: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionReference: string;
  paymentStatus: string;
  notes: string;
  verifiedAt: string;
  recordedAt: string;
  billId: string;
  billNumber: string;
  monthsLabel: string;
  session: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
}

export interface LineItem {
  month: string;
  fee: number;
  alreadyBilled: boolean;
  billNumber: string;
}

export interface ExternalFeeBillItem {
  id: string;
  billNumber: string;
  billDate: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  fatherName: string;
  items: { name: string; amount: number }[];
  totalAmount: number;
  amountPaid: number;
  balance: number;
  paymentMethod: string;
  status: string;
  notes: string;
  editHistory: string;
}

export type CancelBillOutputType = { success: boolean };
export type CollectionReportOutputType = {
  totals: {
    total: number;
    cash: number;
    upi: number;
    bank: number;
    transactions: number;
    students: number;
    outstanding: number;
    awaitingVerification: number;
    awaitingCount: number;
  };
  payments: PaymentItem[];
};
export type DeleteStudentOutputType = { success: boolean };
export type FeeDashboardOutputType = {
  students: number;
  billed: number;
  collected: number;
  outstanding: number;
  thisMonth: number;
  awaitingCount: number;
  billCounts: { paid: number; partial: number; pending: number };
  byClass: { className: string; billed: number; collected: number; outstanding: number }[];
  recent: PaymentItem[];
};
export type GenerateBillOutputType = { billId: string; billNumber: string; skipped: string[] };
export type GenerateClassBillsOutputType = {
  created: number;
  skipped: number;
  results: { studentName: string; outcome: string }[];
};
export type GetBillOutputType = {
  bill: BillItem;
  months: MonthAllocItem[];
  payments: PaymentItem[];
  student: { fatherName: string; phone: string; address: string };
};
export type GetFeeSettingsOutputType = {
  classFees: { id: string; className: string; session: string; monthlyFee: number }[];
  admins: {
    id: string;
    email: string;
    name: string;
    role: string;
    hasPassword: boolean;
    isPrimary: boolean;
    isActive: boolean;
  }[];
};
export type GetLedgerOutputType = {
  student: StudentItem;
  bills: BillItem[];
  months: MonthAllocItem[];
  payments: PaymentItem[];
  totals: {
    totalDue: number;
    totalPaid: number;
    outstanding: number;
    previousBalance: number;
    pendingVerification: number;
  };
};
export type GetMeOutputType = {
  isAdmin: boolean;
  isSuperAdmin: boolean;
  email: string;
  name: string;
  role: string;
};
export type GetOptionsOutputType = {
  sessions: string[];
  classes: string[];
  currentSession: string;
  months: string[];
};
export type ListBillsOutputType = { bills: BillItem[] };
export type ListExternalFeesOutputType = { bills: ExternalFeeBillItem[] };
export type ListPaymentsOutputType = { payments: PaymentItem[] };
export type ListStudentsOutputType = { students: StudentItem[] };
export type ManageAdminOutputType = { success: boolean };
export type PendingReportOutputType = {
  rows: MonthAllocItem[];
  totals: { outstanding: number; students: number; unpaid: number; partial: number };
};
export type PreviewBillOutputType = {
  student: {
    id: string;
    name: string;
    admissionNumber: string;
    className: string;
    session: string;
    fatherName: string;
  };
  monthlyFee: number;
  lines: LineItem[];
  monthsTotal: number;
  previousBalance: number;
  totalDue: number;
  earlierOutstanding: number;
  billedMonths: string[];
};
export type RecordPaymentOutputType = { paymentId: string; receiptNumber: string; paymentStatus: string };
export type SaveClassFeeOutputType = { success: boolean };
export type SaveExternalFeeOutputType = { id: string };
export type SaveStudentOutputType = { id: string };
export type VerifyPaymentOutputType = { paymentStatus: string };

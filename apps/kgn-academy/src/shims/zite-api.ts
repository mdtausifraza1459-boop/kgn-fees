import { ZiteError } from './zite-backend';
import type {
  CancelBillOutputType,
  CollectionReportOutputType,
  DeleteStudentOutputType,
  FeeDashboardOutputType,
  GenerateBillOutputType,
  GenerateClassBillsOutputType,
  GetBillOutputType,
  GetFeeSettingsOutputType,
  GetLedgerOutputType,
  GetMeOutputType,
  GetOptionsOutputType,
  ListBillsOutputType,
  ListExternalFeesOutputType,
  ListPaymentsOutputType,
  ListStudentsOutputType,
  ManageAdminOutputType,
  PendingReportOutputType,
  PreviewBillOutputType,
  RecordPaymentOutputType,
  SaveClassFeeOutputType,
  SaveExternalFeeOutputType,
  SaveStudentOutputType,
  StudentItem,
  VerifyPaymentOutputType,
} from '../lib/api-types';

async function rpc<T>(name: string, input?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/rpc/${encodeURIComponent(name)}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input ?? {}),
  });
  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    throw new ZiteError({
      code: payload?.error || `HTTP_${res.status}`,
      message: payload?.userFacingMessage || `Request failed (${res.status})`,
      userFacingMessage: payload?.userFacingMessage || 'Something went wrong. Please try again.',
    });
  }
  return payload as T;
}

export const cancelBill = (input: { billId: string; reason: string; token?: string }) =>
  rpc<CancelBillOutputType>('cancelBill', input);

export const collectionReport = (input: {
  session?: string;
  month?: string;
  from?: string;
  to?: string;
  className?: string;
  method?: string;
  token?: string;
}) => rpc<CollectionReportOutputType>('collectionReport', input);

export const deleteStudent = (input: { id: string; token?: string }) =>
  rpc<DeleteStudentOutputType>('deleteStudent', input);

export const feeDashboard = (input: { session?: string; token?: string }) =>
  rpc<FeeDashboardOutputType>('feeDashboard', input);

export const generateBill = (input: {
  studentId: string;
  session: string;
  months: string[];
  billDate?: string;
  notes?: string;
  token?: string;
}) => rpc<GenerateBillOutputType>('generateBill', input);

export const generateClassBills = (input: {
  className: string;
  session: string;
  months: string[];
  billDate?: string;
  token?: string;
}) => rpc<GenerateClassBillsOutputType>('generateClassBills', input);

export const getBill = (input: { billId: string; token?: string }) =>
  rpc<GetBillOutputType>('getBill', input);

export const getFeeSettings = (input: { token?: string }) =>
  rpc<GetFeeSettingsOutputType>('getFeeSettings', input);

export const getLedger = (input: { studentId: string; session?: string; token?: string }) =>
  rpc<GetLedgerOutputType>('getLedger', input);

export const getMe = (input: Record<string, unknown> = {}) =>
  rpc<GetMeOutputType>('getMe', input);

export const getOptions = (input: { token?: string } = {}) =>
  rpc<GetOptionsOutputType>('getOptions', input);

export const listBills = (input: {
  session?: string;
  className?: string;
  month?: string;
  search?: string;
  status?: string;
  studentId?: string;
  token?: string;
}) => rpc<ListBillsOutputType>('listBills', input);

export const listExternalFees = (input: { id?: string; studentId?: string; search?: string }) =>
  rpc<ListExternalFeesOutputType>('listExternalFees', input);

export const listPayments = (input: {
  session?: string;
  className?: string;
  method?: string;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  paymentId?: string;
  token?: string;
}) => rpc<ListPaymentsOutputType>('listPayments', input);

export const listStudents = (input: {
  search?: string;
  className?: string;
  session?: string;
  status?: string;
  token?: string;
}) => rpc<ListStudentsOutputType>('listStudents', input);

export const manageAdmin = (input: {
  email?: string;
  name?: string;
  password?: string;
  role?: 'Administrator' | 'Staff';
  updateId?: string;
  removeId?: string;
  token?: string;
}) => rpc<ManageAdminOutputType>('manageAdmin', input);

export const pendingReport = (input: {
  session?: string;
  className?: string;
  month?: string;
  search?: string;
  token?: string;
}) => rpc<PendingReportOutputType>('pendingReport', input);

export const previewBill = (input: {
  studentId: string;
  session: string;
  months: string[];
  token?: string;
}) => rpc<PreviewBillOutputType>('previewBill', input);

export const recordPayment = (input: {
  billId: string;
  amount: number;
  paymentDate?: string;
  paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer';
  transactionReference?: string;
  notes?: string;
  verified?: boolean;
  token?: string;
}) => rpc<RecordPaymentOutputType>('recordPayment', input);

export const saveClassFee = (input: {
  id?: string;
  className: string;
  session: string;
  monthlyFee: number;
  remove?: boolean;
  token?: string;
}) => rpc<SaveClassFeeOutputType>('saveClassFee', input);

export const saveExternalFee = (input: {
  id?: string;
  cancel?: boolean;
  studentId?: string;
  billDate?: string;
  items?: { name: string; amount: number }[];
  amountPaid?: number;
  paymentMethod?: 'Cash' | 'UPI' | 'Bank Transfer';
  notes?: string;
}) => rpc<SaveExternalFeeOutputType>('saveExternalFee', input);

export const saveStudent = (input: Omit<StudentItem, 'id'> & { id?: string; token?: string }) =>
  rpc<SaveStudentOutputType>('saveStudent', input);

export const verifyPayment = (input: {
  paymentId: string;
  action: 'Confirm' | 'Reject' | 'Cancel';
  reason?: string;
  token?: string;
}) => rpc<VerifyPaymentOutputType>('verifyPayment', input);

// ---------- Cloud Status, Turso Seed & ImageKit Media Helpers ----------
export interface ConfigStatus {
  tursoConfigured: boolean;
  imagekitConfigured: boolean;
  adminPasswordConfigured: boolean;
  primaryAdminEmail: string;
}

export async function getConfigStatus(): Promise<ConfigStatus> {
  const res = await fetch('/api/config/status', { credentials: 'include' });
  if (!res.ok) throw new Error('Unable to load server status');
  return res.json();
}

export async function getTursoStatus(): Promise<{ configured: boolean; counts: Record<string, number> | null }> {
  const res = await fetch('/api/admin/turso-status', { credentials: 'include' });
  const data = await res.json();
  if (!res.ok) {
    throw new ZiteError({
      code: data?.error || `HTTP_${res.status}`,
      message: data?.userFacingMessage || 'Unable to check Turso status',
      userFacingMessage: data?.userFacingMessage || 'Unable to check Turso status',
    });
  }
  return data;
}

export async function seedTursoData(): Promise<{ inserted: Record<string, number>; counts: Record<string, number> }> {
  const res = await fetch('/api/admin/seed-turso', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new ZiteError({
      code: data?.error || `HTTP_${res.status}`,
      message: data?.userFacingMessage || 'Data sync failed',
      userFacingMessage: data?.userFacingMessage || 'Data sync failed',
    });
  }
  return data;
}

export async function uploadImageMedia(input: {
  target: 'logo' | 'student';
  studentId?: string;
  fileName: string;
  dataUrl: string;
}): Promise<{ url: string }> {
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new ZiteError({
      code: data?.error || `HTTP_${res.status}`,
      message: data?.userFacingMessage || 'Image upload failed',
      userFacingMessage: data?.userFacingMessage || 'Image upload failed',
    });
  }
  return data;
}

export async function deleteStudentPhoto(studentId: string): Promise<void> {
  const res = await fetch(`/api/media/student-photo/${encodeURIComponent(studentId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ZiteError({
      code: data?.error || `HTTP_${res.status}`,
      message: data?.userFacingMessage || 'Could not remove photo',
      userFacingMessage: data?.userFacingMessage || 'Could not remove photo',
    });
  }
}

export async function readFileAsDataUrl(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Only JPEG, PNG, or WEBP images are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export type {
  CancelBillOutputType,
  CollectionReportOutputType,
  DeleteStudentOutputType,
  FeeDashboardOutputType,
  GenerateBillOutputType,
  GenerateClassBillsOutputType,
  GetBillOutputType,
  GetFeeSettingsOutputType,
  GetLedgerOutputType,
  GetMeOutputType,
  GetOptionsOutputType,
  ListBillsOutputType,
  ListExternalFeesOutputType,
  ListPaymentsOutputType,
  ListStudentsOutputType,
  ManageAdminOutputType,
  PendingReportOutputType,
  PreviewBillOutputType,
  RecordPaymentOutputType,
  SaveClassFeeOutputType,
  SaveExternalFeeOutputType,
  SaveStudentOutputType,
  VerifyPaymentOutputType,
} from '../lib/api-types';

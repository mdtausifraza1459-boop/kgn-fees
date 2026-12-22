import crypto from 'node:crypto';
import type { InValue } from '@libsql/client';
import { dbAll, dbOne, dbRun, ensureSchema, isTursoConfigured } from './tursoDb.ts';
import { ZiteError } from '../src/shims/zite-backend.ts';

export const MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December', 'January', 'February', 'March',
];
export const monthOrder = (m: string) => MONTHS.indexOf(m) + 1;

export type CtxUser = { id: string; email: string; name?: string; picture?: string } | undefined;

export const ALLOWED_EMAILS = ['mdtausifraza1459@gmail.com'];

export const badRequest = (msg: string) =>
  new ZiteError({ code: 'BAD_REQUEST', message: msg, userFacingMessage: msg });

export const newId = (prefix = 'id') => `${prefix}-${crypto.randomUUID()}`;

const n = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function isSuperAdmin(user: CtxUser): boolean {
  return Boolean(user?.email && user.email.trim().toLowerCase() === ALLOWED_EMAILS[0]);
}

export async function isEmailAuthorizedAdmin(user: CtxUser): Promise<boolean> {
  if (!user?.email) return false;
  const email = user.email.trim().toLowerCase();
  if (ALLOWED_EMAILS.includes(email)) return true;
  if (!isTursoConfigured()) return false;
  try {
    const row = await dbOne<{ id: string }>(
      'SELECT id FROM admins WHERE LOWER(email) = ? AND COALESCE(is_active, 1) = 1 LIMIT 1',
      [email]
    );
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function requireAdmin(user: CtxUser): Promise<{ id: string; email: string }> {
  if (!user?.email) {
    throw new ZiteError({
      code: 'UNAUTHORIZED',
      message: 'Login required',
      userFacingMessage: 'Please sign in to continue.',
    });
  }
  const ok = await isEmailAuthorizedAdmin(user);
  if (!ok) {
    throw new ZiteError({
      code: 'FORBIDDEN',
      message: 'Not an administrator',
      userFacingMessage: 'You do not have access to this portal.',
    });
  }
  return { id: user.id, email: user.email.trim().toLowerCase() };
}

export async function requireSuperAdmin(user: CtxUser): Promise<{ id: string; email: string }> {
  const actor = await requireAdmin(user);
  if (!isSuperAdmin(user)) {
    throw new ZiteError({
      code: 'FORBIDDEN',
      message: 'Super admin access required',
      userFacingMessage: 'Only the primary admin (mdtausifraza1459@gmail.com) can manage user accounts.',
    });
  }
  return actor;
}

export type BillFilter = {
  billId?: string;
  studentId?: string;
  session?: string;
  className?: string;
  month?: string;
  search?: string;
  includeCancelled?: boolean;
};

export type BillRow = {
  id: string; billNumber: string; session: string; billDate: string; monthsLabel: string;
  monthsTotal: number; previousBalance: number; totalDue: number; billStatus: string; createdAt: string; notes: string;
  studentId: string; studentName: string; admissionNumber: string; className: string;
  paid: number; pendingVerification: number; remaining: number; status: 'Paid' | 'Partially Paid' | 'Pending' | 'Cancelled';
};

export function statusOf(totalDue: number, paid: number): 'Paid' | 'Partially Paid' | 'Pending' {
  if (paid >= totalDue - 0.001) return 'Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Pending';
}

export async function fetchBills(f: BillFilter): Promise<BillRow[]> {
  await ensureSchema();
  const where: string[] = [];
  const args: InValue[] = [];
  if (!f.includeCancelled) where.push(`COALESCE(b.billStatus, 'Active') <> 'Cancelled'`);
  if (f.billId) { where.push('b.id = ?'); args.push(f.billId); }
  if (f.studentId) { where.push('s.id = ?'); args.push(f.studentId); }
  if (f.session) { where.push('b.academicSession = ?'); args.push(f.session); }
  if (f.className) { where.push('LOWER(s.class) = LOWER(?)'); args.push(f.className); }
  if (f.month) {
    where.push(`EXISTS (SELECT 1 FROM bill_months bm WHERE bm.bill = b.id AND bm.month = ?)`);
    args.push(f.month);
  }
  if (f.search) {
    const q = `%${f.search.trim().toLowerCase()}%`;
    where.push(`(LOWER(s.studentName) LIKE ? OR LOWER(s.admissionNumber) LIKE ? OR LOWER(b.billNumber) LIKE ?)`);
    args.push(q, q, q);
  }

  const sql = `
    SELECT
      b.id AS id,
      b.billNumber AS billNumber,
      b.academicSession AS session,
      b.billDate AS billDate,
      b.monthsLabel AS monthsLabel,
      COALESCE(b.monthsTotal, 0) AS monthsTotal,
      COALESCE(b.previousBalance, 0) AS previousBalance,
      COALESCE(b.totalDue, 0) AS totalDue,
      COALESCE(b.billStatus, 'Active') AS billStatus,
      b.created_at AS createdAt,
      b.notes AS notes,
      s.id AS studentId,
      s.studentName AS studentName,
      s.admissionNumber AS admissionNumber,
      s.class AS className,
      COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill = b.id AND p.paymentStatus = 'Confirmed'), 0) AS paid,
      COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill = b.id AND p.paymentStatus = 'Pending Verification'), 0) AS pendingVerification
    FROM fee_bills b
    JOIN students s ON s.id = b.student
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY b.created_at DESC, b.billDate DESC`;

  const rows = await dbAll<Record<string, unknown>>(sql, args);
  return rows.map((r) => {
    const totalDue = n(r.totalDue);
    const paid = n(r.paid);
    const cancelled = s(r.billStatus) === 'Cancelled';
    return {
      id: s(r.id),
      billNumber: s(r.billNumber),
      session: s(r.session),
      billDate: s(r.billDate).slice(0, 10),
      monthsLabel: s(r.monthsLabel),
      monthsTotal: n(r.monthsTotal),
      previousBalance: n(r.previousBalance),
      totalDue,
      billStatus: s(r.billStatus),
      createdAt: s(r.createdAt),
      notes: s(r.notes),
      studentId: s(r.studentId),
      studentName: s(r.studentName),
      admissionNumber: s(r.admissionNumber),
      className: s(r.className),
      paid,
      pendingVerification: n(r.pendingVerification),
      remaining: cancelled ? 0 : Math.max(0, n(totalDue - paid)),
      status: cancelled ? 'Cancelled' : statusOf(totalDue, paid),
    };
  });
}

export type MonthLine = { billId: string; month: string; monthOrder: number; feeAmount: number; session: string };

export async function fetchMonths(billIds: string[]): Promise<MonthLine[]> {
  if (billIds.length === 0) return [];
  const out: MonthLine[] = [];
  const chunkSize = 200;
  for (let i = 0; i < billIds.length; i += chunkSize) {
    const chunk = billIds.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(', ');
    const rows = await dbAll<Record<string, unknown>>(
      `SELECT bill AS billId, month, COALESCE(monthOrder, 0) AS monthOrder, COALESCE(feeAmount, 0) AS feeAmount, academicSession AS session
       FROM bill_months
       WHERE bill IN (${placeholders})
       ORDER BY monthOrder ASC`,
      chunk
    );
    for (const r of rows) {
      out.push({
        billId: s(r.billId),
        month: s(r.month),
        monthOrder: n(r.monthOrder),
        feeAmount: n(r.feeAmount),
        session: s(r.session),
      });
    }
  }
  return out;
}

export type MonthAlloc = {
  billId: string; billNumber: string; month: string; monthOrder: number; session: string;
  studentId: string; studentName: string; admissionNumber: string; className: string;
  feeDue: number; previousBalance: number; totalDue: number; paid: number; remaining: number;
  status: 'Paid' | 'Partially Paid' | 'Pending';
};

export function allocate(bills: BillRow[], months: MonthLine[]): MonthAlloc[] {
  const byBill = new Map<string, MonthLine[]>();
  for (const m of months) {
    const list = byBill.get(m.billId);
    if (list) list.push(m);
    else byBill.set(m.billId, [m]);
  }
  const out: MonthAlloc[] = [];
  for (const b of bills) {
    if (b.status === 'Cancelled') continue;
    let pool = b.paid;
    const lines = [...(byBill.get(b.id) ?? [])].sort((a, c) => a.monthOrder - c.monthOrder);
    lines.forEach((m, i) => {
      const prev = i === 0 ? b.previousBalance : 0;
      const total = n(m.feeAmount + prev);
      const paid = n(Math.min(pool, total));
      pool = n(pool - paid);
      out.push({
        billId: b.id, billNumber: b.billNumber, month: m.month, monthOrder: m.monthOrder, session: b.session,
        studentId: b.studentId, studentName: b.studentName, admissionNumber: b.admissionNumber, className: b.className,
        feeDue: m.feeAmount, previousBalance: prev, totalDue: total, paid, remaining: n(total - paid),
        status: statusOf(total, paid),
      });
    });
  }
  return out;
}

export type PaymentFilter = {
  paymentId?: string; billId?: string; studentId?: string; session?: string; className?: string;
  method?: string; status?: string; from?: string; to?: string; search?: string;
};

export type PaymentRow = {
  id: string; receiptNumber: string; amount: number; paymentDate: string; paymentMethod: string;
  transactionReference: string; paymentStatus: string; notes: string; verifiedAt: string; recordedAt: string;
  billId: string; billNumber: string; monthsLabel: string; session: string;
  studentId: string; studentName: string; admissionNumber: string; className: string;
};

export async function fetchPayments(f: PaymentFilter): Promise<PaymentRow[]> {
  await ensureSchema();
  const where: string[] = [];
  const args: InValue[] = [];
  if (f.paymentId) { where.push('p.id = ?'); args.push(f.paymentId); }
  if (f.billId) { where.push('b.id = ?'); args.push(f.billId); }
  if (f.studentId) { where.push('s.id = ?'); args.push(f.studentId); }
  if (f.session) { where.push('b.academicSession = ?'); args.push(f.session); }
  if (f.className) { where.push('LOWER(s.class) = LOWER(?)'); args.push(f.className); }
  if (f.method) { where.push('p.paymentMethod = ?'); args.push(f.method); }
  if (f.status) { where.push('p.paymentStatus = ?'); args.push(f.status); }
  if (f.from) { where.push('SUBSTR(p.paymentDate, 1, 10) >= ?'); args.push(f.from); }
  if (f.to) { where.push('SUBSTR(p.paymentDate, 1, 10) <= ?'); args.push(f.to); }
  if (f.search) {
    const q = `%${f.search.trim().toLowerCase()}%`;
    where.push(`(LOWER(s.studentName) LIKE ? OR LOWER(s.admissionNumber) LIKE ? OR LOWER(p.receiptNumber) LIKE ?)`);
    args.push(q, q, q);
  }

  const sql = `
    SELECT
      p.id AS id, p.receiptNumber AS receiptNumber, COALESCE(p.amount, 0) AS amount,
      p.paymentDate AS paymentDate, p.paymentMethod AS paymentMethod,
      p.transactionReference AS transactionReference, p.paymentStatus AS paymentStatus,
      p.notes AS notes, p.verifiedAt AS verifiedAt, p.created_at AS recordedAt,
      b.id AS billId, b.billNumber AS billNumber, b.monthsLabel AS monthsLabel, b.academicSession AS session,
      s.id AS studentId, s.studentName AS studentName, s.admissionNumber AS admissionNumber, s.class AS className
    FROM payments p
    JOIN fee_bills b ON b.id = p.bill
    JOIN students s ON s.id = b.student
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY p.paymentDate DESC, p.created_at DESC`;

  const rows = await dbAll<Record<string, unknown>>(sql, args);
  return rows.map((r) => ({
    id: s(r.id),
    receiptNumber: s(r.receiptNumber),
    amount: n(r.amount),
    paymentDate: s(r.paymentDate).slice(0, 10),
    paymentMethod: s(r.paymentMethod),
    transactionReference: s(r.transactionReference),
    paymentStatus: s(r.paymentStatus),
    notes: s(r.notes),
    verifiedAt: s(r.verifiedAt),
    recordedAt: s(r.recordedAt),
    billId: s(r.billId),
    billNumber: s(r.billNumber),
    monthsLabel: s(r.monthsLabel),
    session: s(r.session),
    studentId: s(r.studentId),
    studentName: s(r.studentName),
    admissionNumber: s(r.admissionNumber),
    className: s(r.className),
  }));
}

export function makeNumber(prefix: string) {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  const ymd = `${d.getUTCFullYear().toString().slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const rand = (Date.now() % 100000).toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${ymd}-${rand}`;
}

export const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export async function billedMonthKeys(studentId: string, session: string) {
  const rows = await dbAll<Record<string, unknown>>(
    `SELECT bm.month AS month, b.billNumber AS billNumber, b.id AS billId
     FROM bill_months bm
     JOIN fee_bills b ON b.id = bm.bill
     WHERE b.student = ? AND bm.academicSession = ?
       AND COALESCE(b.billStatus, 'Active') <> 'Cancelled'
     ORDER BY b.created_at ASC, b.id ASC`,
    [studentId, session]
  );
  return rows.map((r) => ({ month: s(r.month), billNumber: s(r.billNumber), billId: s(r.billId) }));
}

export async function openingBalanceUsed(studentId: string): Promise<boolean> {
  const row = await dbOne<{ c: number }>(
    `SELECT COUNT(*) AS c FROM fee_bills
     WHERE student = ? AND COALESCE(billStatus, 'Active') <> 'Cancelled' AND COALESCE(previousBalance, 0) > 0`,
    [studentId]
  );
  return Number(row?.c ?? 0) > 0;
}

export async function feeFor(studentId: string, session: string) {
  const st = await dbOne<Record<string, unknown>>('SELECT * FROM students WHERE id = ?', [studentId]);
  if (!st) throw badRequest('Student not found');
  let fee = Number(st.monthlyFee ?? 0);
  const cls = s(st.class);
  if (!fee && cls) {
    const cf = await dbOne<{ monthlyFee: number }>(
      `SELECT monthlyFee FROM class_fees WHERE LOWER(class) = LOWER(?) AND LOWER(academicSession) = LOWER(?) LIMIT 1`,
      [cls, session]
    );
    fee = Number(cf?.monthlyFee ?? 0);
  }
  return { student: st, fee };
}

export async function previewBill(studentId: string, session: string, months: string[]) {
  const { student, fee } = await feeFor(studentId, session);
  const billed = await billedMonthKeys(studentId, session);
  const billedMap = new Map(billed.map((b) => [b.month, b.billNumber]));
  const sorted = [...new Set(months)].filter((m) => MONTHS.includes(m)).sort((a, b) => monthOrder(a) - monthOrder(b));
  const lines = sorted.map((m) => ({ month: m, fee, alreadyBilled: billedMap.has(m), billNumber: billedMap.get(m) ?? '' }));
  const chargeable = lines.filter((l) => !l.alreadyBilled);
  const opening = Number(student.openingBalance ?? 0);
  const previousBalance = opening > 0 && !(await openingBalanceUsed(studentId)) ? opening : 0;
  const earlier = await fetchBills({ studentId });
  const earlierOutstanding = earlier.reduce((a, b) => a + b.remaining, 0);
  const monthsTotal = n(chargeable.reduce((a, l) => a + l.fee, 0));
  return {
    student: {
      id: s(student.id),
      name: s(student.studentName),
      admissionNumber: s(student.admissionNumber),
      className: s(student.class),
      session,
      fatherName: s(student.fatherName),
    },
    monthlyFee: fee,
    lines,
    monthsTotal,
    previousBalance,
    totalDue: n(monthsTotal + (chargeable.length ? previousBalance : 0)),
    earlierOutstanding: n(earlierOutstanding),
    billedMonths: billed.map((b) => b.month),
  };
}

export async function createBill(
  studentId: string,
  session: string,
  months: string[],
  billDate: string,
  notes: string,
  createdBy = ''
) {
  const p = await previewBill(studentId, session, months);
  const chargeable = p.lines.filter((l) => !l.alreadyBilled);
  if (chargeable.length === 0) throw badRequest('All selected months are already billed for this student and session.');
  if (p.monthlyFee <= 0) throw badRequest('Monthly fee is not set for this student or class. Set it in Fee Settings.');

  const billId = newId('bill');
  const billNumber = makeNumber('KGN-B');
  const now = new Date().toISOString();

  await dbRun(
    `INSERT INTO fee_bills (
      id, billNumber, student, academicSession, billDate, monthsLabel, monthsTotal,
      previousBalance, totalDue, billStatus, notes, createdBy, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)`,
    [
      billId,
      billNumber,
      studentId,
      session,
      billDate,
      chargeable.map((l) => l.month).join(', '),
      p.monthsTotal,
      p.previousBalance,
      p.totalDue,
      notes,
      createdBy,
      now,
    ]
  );

  for (const l of chargeable) {
    await dbRun(
      `INSERT INTO bill_months (id, monthKey, bill, student, academicSession, month, monthOrder, feeAmount, cancelled, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        newId('bm'),
        `${studentId}|${session}|${l.month}`,
        billId,
        studentId,
        session,
        l.month,
        monthOrder(l.month),
        l.fee,
        now,
      ]
    );
  }

  // Concurrency guard
  const after = await billedMonthKeys(studentId, session);
  const firstOwner = new Map<string, string>();
  after.forEach((r) => {
    if (!firstOwner.has(r.month)) firstOwner.set(r.month, r.billId);
  });
  const clash = chargeable.some((l) => firstOwner.get(l.month) !== billId);
  if (clash) {
    await dbRun(
      `UPDATE fee_bills SET billStatus = 'Cancelled', notes = 'Auto-cancelled: duplicate month detected during simultaneous billing.' WHERE id = ?`,
      [billId]
    );
    throw new ZiteError({
      code: 'CONFLICT',
      message: 'Duplicate',
      userFacingMessage: 'Another bill for one of these months was created at the same time. Please refresh and try again.',
    });
  }

  return { billId, billNumber, skipped: p.lines.filter((l) => l.alreadyBilled).map((l) => l.month) };
}

export async function sessions(): Promise<string[]> {
  const rows = await dbAll<{ session: string }>(
    `SELECT DISTINCT v AS session FROM (
      SELECT academicSession AS v FROM students
      UNION SELECT academicSession AS v FROM fee_bills
      UNION SELECT academicSession AS v FROM class_fees
    ) WHERE v IS NOT NULL AND v <> '' ORDER BY 1 DESC`
  );
  return rows.map((r) => s(r.session));
}

export async function classes(): Promise<string[]> {
  const rows = await dbAll<{ cls: string }>(
    `SELECT DISTINCT v AS cls FROM (
      SELECT class AS v FROM students
      UNION SELECT class AS v FROM class_fees
    ) WHERE v IS NOT NULL AND v <> ''`
  );
  const order = ['NURSERY', 'LKG', 'UKG'];
  const rank = (c: string) => {
    const i = order.indexOf(c.toUpperCase());
    return i >= 0 ? i - 10 : Number(c) || 100;
  };
  return rows.map((r) => s(r.cls)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export function currentSession() {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

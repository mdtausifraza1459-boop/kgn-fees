// Shared backend helpers for the fee system. Backend is the source of truth
// for every financial number shown in the app.
import { zite } from 'zitejs/db';
import { ZiteError } from 'zitejs/backend';

export const MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December', 'January', 'February', 'March',
];
export const monthOrder = (m: string) => MONTHS.indexOf(m) + 1;

type CtxUser = { id: string; email: string } | undefined;

// ---------- Authorization ----------
// Only these Gmail accounts (plus any added under Fee Settings) can open the portal.
export const ALLOWED_EMAILS = ['mdtausifraza1459@gmail.com', 'sabirali8292929156@gmail.com'];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function requireAdmin(user: CtxUser, _token?: string): Promise<{ id: string | null; email: string }> {
  if (!user) throw new ZiteError({ code: 'UNAUTHORIZED', message: 'Login required', userFacingMessage: 'Please sign in.' });
  if (ALLOWED_EMAILS.includes(user.email.toLowerCase())) return { id: user.id, email: user.email };
  const { records } = await zite.admins.findAll({ limit: 500 });
  const email = user.email.toLowerCase();
  const ok = records.some((a) => {
    const ids = Array.isArray(a.user) ? a.user : a.user ? [a.user] : [];
    return ids.includes(user.id) || (a.email ?? '').toLowerCase() === email;
  });
  if (!ok) {
    throw new ZiteError({ code: 'FORBIDDEN', message: 'Not an administrator', userFacingMessage: 'You do not have administrator access.' });
  }
  return { id: user.id, email: user.email };
}

export const badRequest = (msg: string) => new ZiteError({ code: 'BAD_REQUEST', message: msg, userFacingMessage: msg });

// ---------- SQL helpers ----------
const n = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export async function sqlAll(query: string, params: unknown[] = []) {
  const out: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += 2000) {
    const res = await zite.sql({ query: `${query} LIMIT 2000 OFFSET ${offset}`, params });
    out.push(...res.rows);
    if (res.rows.length < 2000) break;
  }
  return out;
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

function billWhere(f: BillFilter) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.split('?').join(`$${params.length}`)); };
  if (!f.includeCancelled) where.push(`COALESCE(b."billStatus", 'Active') <> 'Cancelled'`);
  if (f.billId) add(`b.id::text = ?`, f.billId);
  if (f.studentId) add(`s.id::text = ?`, f.studentId);
  if (f.session) add(`b."academicSession" = ?`, f.session);
  if (f.className) add(`s."class" = ?`, f.className);
  if (f.month) add(`EXISTS (SELECT 1 FROM "BillMonthsFeeBills" x JOIN "BillMonths" xm ON xm.id = x."billMonthsId" WHERE x."feeBillsId" = b.id AND xm."month" = ?)`, f.month);
  if (f.search) add(`(s."studentName" ILIKE ? OR s."admissionNumber" ILIKE ?)`, `%${f.search}%`);
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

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
  const { clause, params } = billWhere(f);
  const rows = await sqlAll(`
    SELECT b.id::text AS "id", b."billNumber" AS "billNumber", b."academicSession" AS "session",
      to_char(b."billDate", 'YYYY-MM-DD') AS "billDate", b."monthsLabel" AS "monthsLabel",
      COALESCE(b."monthsTotal", 0) AS "monthsTotal", COALESCE(b."previousBalance", 0) AS "previousBalance",
      COALESCE(b."totalDue", 0) AS "totalDue", COALESCE(b."billStatus", 'Active') AS "billStatus",
      b.created_at AS "createdAt", b."notes" AS "notes",
      s.id::text AS "studentId", s."studentName" AS "studentName", s."admissionNumber" AS "admissionNumber", s."class" AS "className",
      COALESCE(pay.confirmed, 0) AS "paid", COALESCE(pay.pending, 0) AS "pendingVerification"
    FROM "FeeBills" b
    JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
    JOIN "Students" s ON s.id = fs."studentsId"
    LEFT JOIN LATERAL (
      SELECT SUM(p."amount") FILTER (WHERE p."paymentStatus" = 'Confirmed') AS confirmed,
             SUM(p."amount") FILTER (WHERE p."paymentStatus" = 'Pending Verification') AS pending
      FROM "FeeBillsPayments" fp JOIN "Payments" p ON p.id = fp."paymentsId"
      WHERE fp."feeBillsId" = b.id
    ) pay ON true
    ${clause}
    ORDER BY b.created_at DESC`, params);
  return rows.map((r) => {
    const totalDue = n(r.totalDue);
    const paid = n(r.paid);
    const cancelled = s(r.billStatus) === 'Cancelled';
    return {
      id: s(r.id), billNumber: s(r.billNumber), session: s(r.session), billDate: s(r.billDate),
      monthsLabel: s(r.monthsLabel), monthsTotal: n(r.monthsTotal), previousBalance: n(r.previousBalance),
      totalDue, billStatus: s(r.billStatus), createdAt: s(r.createdAt), notes: s(r.notes),
      studentId: s(r.studentId), studentName: s(r.studentName), admissionNumber: s(r.admissionNumber), className: s(r.className),
      paid, pendingVerification: n(r.pendingVerification),
      remaining: cancelled ? 0 : Math.max(0, n(totalDue - paid)),
      status: cancelled ? 'Cancelled' : statusOf(totalDue, paid),
    };
  });
}

export type MonthLine = { billId: string; month: string; monthOrder: number; feeAmount: number; session: string };

export async function fetchMonths(billIds: string[]): Promise<MonthLine[]> {
  if (billIds.length === 0) return [];
  const rows = await sqlAll(`
    SELECT bm."feeBillsId"::text AS "billId", m."month" AS "month", COALESCE(m."monthOrder", 0) AS "monthOrder",
      COALESCE(m."feeAmount", 0) AS "feeAmount", m."academicSession" AS "session"
    FROM "BillMonths" m JOIN "BillMonthsFeeBills" bm ON bm."billMonthsId" = m.id
    WHERE bm."feeBillsId"::text = ANY(string_to_array($1, ','))
    ORDER BY m."monthOrder"`, [billIds.join(',')]);
  return rows.map((r) => ({ billId: s(r.billId), month: s(r.month), monthOrder: n(r.monthOrder), feeAmount: n(r.feeAmount), session: s(r.session) }));
}

export type MonthAlloc = {
  billId: string; billNumber: string; month: string; monthOrder: number; session: string;
  studentId: string; studentName: string; admissionNumber: string; className: string;
  feeDue: number; previousBalance: number; totalDue: number; paid: number; remaining: number;
  status: 'Paid' | 'Partially Paid' | 'Pending';
};

// Confirmed money on a bill is applied first to its previous balance, then to
// months in session order. This gives an exact, repeatable month-wise view.
export function allocate(bills: BillRow[], months: MonthLine[]): MonthAlloc[] {
  const byBill = new Map<string, MonthLine[]>();
  months.forEach((m) => byBill.set(m.billId, [...(byBill.get(m.billId) ?? []), m]));
  const out: MonthAlloc[] = [];
  for (const b of bills) {
    if (b.status === 'Cancelled') continue;
    let pool = b.paid;
    const lines = (byBill.get(b.id) ?? []).sort((a, c) => a.monthOrder - c.monthOrder);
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
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.split('?').join(`$${params.length}`)); };
  if (f.paymentId) add(`p.id::text = ?`, f.paymentId);
  if (f.billId) add(`b.id::text = ?`, f.billId);
  if (f.studentId) add(`s.id::text = ?`, f.studentId);
  if (f.session) add(`b."academicSession" = ?`, f.session);
  if (f.className) add(`s."class" = ?`, f.className);
  if (f.method) add(`p."paymentMethod" = ?`, f.method);
  if (f.status) add(`p."paymentStatus" = ?`, f.status);
  if (f.from) add(`p."paymentDate" >= ?::date`, f.from);
  if (f.to) add(`p."paymentDate" < (?::date + 1)`, f.to);
  if (f.search) add(`(s."studentName" ILIKE ? OR s."admissionNumber" ILIKE ? OR p."receiptNumber" ILIKE ?)`, `%${f.search}%`);
  const rows = await sqlAll(`
    SELECT p.id::text AS "id", p."receiptNumber" AS "receiptNumber", COALESCE(p."amount", 0) AS "amount",
      to_char(p."paymentDate", 'YYYY-MM-DD') AS "paymentDate", p."paymentMethod" AS "paymentMethod",
      p."transactionReference" AS "transactionReference", p."paymentStatus" AS "paymentStatus", p."notes" AS "notes",
      p."verifiedAt" AS "verifiedAt", p.created_at AS "recordedAt",
      b.id::text AS "billId", b."billNumber" AS "billNumber", b."monthsLabel" AS "monthsLabel", b."academicSession" AS "session",
      s.id::text AS "studentId", s."studentName" AS "studentName", s."admissionNumber" AS "admissionNumber", s."class" AS "className"
    FROM "Payments" p
    JOIN "FeeBillsPayments" fp ON fp."paymentsId" = p.id
    JOIN "FeeBills" b ON b.id = fp."feeBillsId"
    JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
    JOIN "Students" s ON s.id = fs."studentsId"
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY p."paymentDate" DESC NULLS LAST, p.created_at DESC`, params);
  return rows.map((r) => ({
    id: s(r.id), receiptNumber: s(r.receiptNumber), amount: n(r.amount), paymentDate: s(r.paymentDate),
    paymentMethod: s(r.paymentMethod), transactionReference: s(r.transactionReference), paymentStatus: s(r.paymentStatus),
    notes: s(r.notes), verifiedAt: s(r.verifiedAt), recordedAt: s(r.recordedAt),
    billId: s(r.billId), billNumber: s(r.billNumber), monthsLabel: s(r.monthsLabel), session: s(r.session),
    studentId: s(r.studentId), studentName: s(r.studentName), admissionNumber: s(r.admissionNumber), className: s(r.className),
  }));
}

// ---------- Numbering ----------
export function makeNumber(prefix: string) {
  const d = new Date();
  const ymd = `${d.getUTCFullYear().toString().slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const rand = (Date.now() % 100000).toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${ymd}-${rand}`;
}

export const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

// ---------- Billing ----------
export async function billedMonthKeys(studentId: string, session: string) {
  const rows = await sqlAll(`
    SELECT m."month" AS "month", b."billNumber" AS "billNumber", m.id::text AS "lineId", b.created_at AS "createdAt", b.id::text AS "billId"
    FROM "BillMonths" m
    JOIN "BillMonthsFeeBills" bm ON bm."billMonthsId" = m.id
    JOIN "FeeBills" b ON b.id = bm."feeBillsId"
    JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
    WHERE fs."studentsId"::text = $1 AND m."academicSession" = $2
      AND COALESCE(b."billStatus", 'Active') <> 'Cancelled'
    ORDER BY b.created_at ASC, b.id ASC`, [studentId, session]);
  return rows.map((r) => ({ month: s(r.month), billNumber: s(r.billNumber), billId: s(r.billId) }));
}

export async function openingBalanceUsed(studentId: string) {
  const rows = await zite.sql({
    query: `SELECT COUNT(*) AS c FROM "FeeBills" b JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
      WHERE fs."studentsId"::text = $1 AND COALESCE(b."billStatus", 'Active') <> 'Cancelled' AND COALESCE(b."previousBalance", 0) > 0`,
    params: [studentId],
  });
  return Number(rows.rows[0]?.c ?? 0) > 0;
}

export async function feeFor(studentId: string, session: string) {
  const st = await zite.students.findOne({ id: studentId });
  if (!st) throw badRequest('Student not found');
  let fee = Number(st.monthlyFee ?? 0);
  if (!fee && st.class) {
    const cf = await zite.classFees.findOne({ filters: { class: st.class, academicSession: session } });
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
      id: student.id, name: student.studentName ?? '', admissionNumber: student.admissionNumber ?? '',
      className: student.class ?? '', session, fatherName: student.fatherName ?? '',
    },
    monthlyFee: fee, lines, monthsTotal, previousBalance,
    totalDue: n(monthsTotal + (chargeable.length ? previousBalance : 0)),
    earlierOutstanding: n(earlierOutstanding),
    billedMonths: billed.map((b) => b.month),
  };
}

export async function createBill(studentId: string, session: string, months: string[], billDate: string, notes: string) {
  const p = await previewBill(studentId, session, months);
  const chargeable = p.lines.filter((l) => !l.alreadyBilled);
  if (chargeable.length === 0) throw badRequest('All selected months are already billed for this student and session.');
  if (p.monthlyFee <= 0) throw badRequest('Monthly fee is not set for this student or class. Set it in Fee Settings.');
  const billNumber = makeNumber('KGN-B');
  const bill = await zite.feeBills.create({
    record: {
      billNumber, student: studentId, academicSession: session, billDate,
      monthsLabel: chargeable.map((l) => l.month).join(', '),
      monthsTotal: p.monthsTotal, previousBalance: p.previousBalance, totalDue: p.totalDue,
      billStatus: 'Active', notes,
    },
  });
  await zite.billMonths.bulkCreate({
    records: chargeable.map((l) => ({
      monthKey: `${studentId}|${session}|${l.month}`, bill: bill.id, student: studentId,
      academicSession: session, month: l.month, monthOrder: monthOrder(l.month), feeAmount: l.fee, cancelled: false,
    })),
  });
  // Concurrency guard: if another request billed one of these months at the
  // same moment, the earlier bill wins and this one is cancelled.
  const after = await billedMonthKeys(studentId, session);
  const firstOwner = new Map<string, string>();
  after.forEach((r) => { if (!firstOwner.has(r.month)) firstOwner.set(r.month, r.billId); });
  const clash = chargeable.some((l) => firstOwner.get(l.month) !== bill.id);
  if (clash) {
    await zite.feeBills.update({ id: bill.id, record: { billStatus: 'Cancelled', notes: 'Auto-cancelled: duplicate month detected during simultaneous billing.' } });
    throw new ZiteError({ code: 'CONFLICT', message: 'Duplicate', userFacingMessage: 'Another bill for one of these months was created at the same time. Please refresh and try again.' });
  }
  return { billId: bill.id, billNumber, skipped: p.lines.filter((l) => l.alreadyBilled).map((l) => l.month) };
}

export async function sessions() {
  const rows = await zite.sql({
    query: `SELECT DISTINCT v AS "session" FROM (
      SELECT "academicSession" AS v FROM "Students" UNION SELECT "academicSession" FROM "FeeBills" UNION SELECT "academicSession" FROM "ClassFees"
    ) t WHERE v IS NOT NULL AND v <> '' ORDER BY 1 DESC`,
  });
  return rows.rows.map((r) => s(r.session));
}

export async function classes() {
  const rows = await zite.sql({
    query: `SELECT DISTINCT v AS "cls" FROM (SELECT "class" AS v FROM "Students" UNION SELECT "class" FROM "ClassFees") t WHERE v IS NOT NULL AND v <> '' ORDER BY 1`,
  });
  const order = ['NURSERY', 'LKG', 'UKG'];
  const rank = (c: string) => { const i = order.indexOf(c.toUpperCase()); return i >= 0 ? i - 10 : Number(c) || 100; };
  return rows.rows.map((r) => s(r.cls)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export function currentSession() {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

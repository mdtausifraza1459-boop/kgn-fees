// In-memory + localStorage-backed mock implementation of zitejs/db.
// Preserves all relational operations and SQL queries used by src/server/fees.ts
// and src/api/*.ts without requiring a remote Zite database connection.

import { SEED_DATA } from './seed-data';

type AnyRecord = Record<string, any>;

interface DBState {
  admins: AnyRecord[];
  students: AnyRecord[];
  classFees: AnyRecord[];
  feeBills: AnyRecord[];
  billMonths: AnyRecord[];
  payments: AnyRecord[];
  externalFeeBills: AnyRecord[];
  seq: number;
}

const STORAGE_KEY = 'kgn_academy_db_v2';

function cloneRows(rows: AnyRecord[] | undefined): AnyRecord[] {
  return Array.isArray(rows) ? rows.map((r) => ({ ...r })) : [];
}

function createEmptyState(): DBState {
  return {
    admins: cloneRows(SEED_DATA.admins),
    students: cloneRows(SEED_DATA.students),
    classFees: cloneRows(SEED_DATA.classFees),
    feeBills: cloneRows(SEED_DATA.feeBills),
    billMonths: cloneRows(SEED_DATA.billMonths),
    payments: cloneRows(SEED_DATA.payments),
    externalFeeBills: cloneRows(SEED_DATA.externalFeeBills),
    seq: 1000,
  };
}

function loadState(): DBState {
  try {
    if (typeof window === 'undefined') return createEmptyState();
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<DBState>;
    return {
      admins: Array.isArray(parsed.admins) && parsed.admins.length ? parsed.admins : cloneRows(SEED_DATA.admins),
      students: Array.isArray(parsed.students) ? parsed.students : cloneRows(SEED_DATA.students),
      classFees: Array.isArray(parsed.classFees) ? parsed.classFees : cloneRows(SEED_DATA.classFees),
      feeBills: Array.isArray(parsed.feeBills) ? parsed.feeBills : cloneRows(SEED_DATA.feeBills),
      billMonths: Array.isArray(parsed.billMonths) ? parsed.billMonths : cloneRows(SEED_DATA.billMonths),
      payments: Array.isArray(parsed.payments) ? parsed.payments : cloneRows(SEED_DATA.payments),
      externalFeeBills: Array.isArray(parsed.externalFeeBills) ? parsed.externalFeeBills : cloneRows(SEED_DATA.externalFeeBills),
      seq: typeof parsed.seq === 'number' ? parsed.seq : 1000,
    };
  } catch {
    return createEmptyState();
  }
}

let state: DBState = loadState();

function persist() {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore quota/private-mode errors
  }
}

function nextId(prefix: string): string {
  state.seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${state.seq}`;
}

function matchesFilters(row: AnyRecord, filters?: Record<string, any>, tableKey?: TableKey): boolean {
  if (!filters) return true;
  return Object.entries(filters).every(([k, v]) => {
    if (v === undefined) return true;
    const rv = String(row[k] ?? '').trim();
    const fv = String(v ?? '').trim();
    if (tableKey === 'classFees' && k === 'class') {
      return rv.toLowerCase() === fv.toLowerCase();
    }
    return rv === fv;
  });
}

function sortRows(rows: AnyRecord[], sort?: { field: string; direction?: 'asc' | 'desc' }[]): AnyRecord[] {
  if (!sort || sort.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const s of sort) {
      const av = String(a[s.field] ?? '');
      const bv = String(b[s.field] ?? '');
      const cmp = av.localeCompare(bv);
      if (cmp !== 0) return s.direction === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

type TableKey = 'admins' | 'students' | 'classFees' | 'feeBills' | 'billMonths' | 'payments' | 'externalFeeBills';

function makeTable(key: TableKey, prefix: string) {
  return {
    async findAll(opts?: { filters?: Record<string, any>; limit?: number; sort?: { field: string; direction?: 'asc' | 'desc' }[] }) {
      const filtered = state[key].filter((r) => matchesFilters(r, opts?.filters, key));
      const sorted = sortRows(filtered, opts?.sort);
      const records = opts?.limit ? sorted.slice(0, opts.limit) : sorted;
      return { records };
    },
    async findOne(opts: { id?: string; filters?: Record<string, any> }) {
      if (opts.id) {
        return state[key].find((r) => r.id === opts.id) ?? null;
      }
      return state[key].find((r) => matchesFilters(r, opts.filters, key)) ?? null;
    },
    async create(opts: { record: AnyRecord }) {
      const rec: AnyRecord = {
        id: nextId(prefix),
        created_at: new Date().toISOString(),
        ...opts.record,
      };
      state[key].push(rec);
      persist();
      return rec;
    },
    async update(opts: { id: string; record: AnyRecord }) {
      const idx = state[key].findIndex((r) => r.id === opts.id);
      if (idx === -1) return null;
      state[key][idx] = { ...state[key][idx], ...opts.record };
      persist();
      return state[key][idx];
    },
    async delete(opts: { id: string }) {
      state[key] = state[key].filter((r) => r.id !== opts.id);
      persist();
      return { success: true };
    },
    async bulkCreate(opts: { records: AnyRecord[]; matchOn?: string[] }) {
      const created: AnyRecord[] = [];
      for (const item of opts.records) {
        if (opts.matchOn && opts.matchOn.length > 0) {
          const existingIdx = state[key].findIndex((r) =>
            opts.matchOn!.every((field) => String(r[field] ?? '') === String(item[field] ?? ''))
          );
          if (existingIdx >= 0) {
            state[key][existingIdx] = { ...state[key][existingIdx], ...item };
            created.push(state[key][existingIdx]);
            continue;
          }
        }
        const rec: AnyRecord = {
          id: nextId(prefix),
          created_at: new Date().toISOString(),
          ...item,
        };
        state[key].push(rec);
        created.push(rec);
      }
      persist();
      return { records: created };
    },
  };
}

function getParam(query: string, params: unknown[], pattern: RegExp): string | undefined {
  const m = query.match(pattern);
  if (!m) return undefined;
  const idx = Number(m[1]) - 1;
  return params[idx] !== undefined && params[idx] !== null ? String(params[idx]) : undefined;
}

function ilike(val: unknown, pattern: string): boolean {
  const needle = pattern.replace(/^%|%$/g, '').toLowerCase();
  if (!needle) return true;
  return String(val ?? '').toLowerCase().includes(needle);
}

function linkedId(val: unknown): string {
  if (Array.isArray(val)) return String(val[0] ?? '');
  return String(val ?? '');
}

function applyLimitOffset(q: string, rows: AnyRecord[]): AnyRecord[] {
  const m = q.match(/LIMIT\s+(\d+)(?:\s+OFFSET\s+(\d+))?/i);
  if (!m) return rows;
  const limit = Number(m[1]);
  const offset = m[2] ? Number(m[2]) : 0;
  return rows.slice(offset, offset + limit);
}

async function runSql({ query, params = [] }: { query: string; params?: unknown[] }): Promise<{ rows: AnyRecord[] }> {
  const q = query.replace(/\s+/g, ' ').trim();
  const res = await runSqlInner(q, params);
  return { rows: applyLimitOffset(q, res.rows) };
}

async function runSqlInner(q: string, params: unknown[]): Promise<{ rows: AnyRecord[] }> {

  // 1. feeDashboard active student count
  if (q.includes('SELECT COUNT(*) AS c FROM "Students"')) {
    const c = state.students.filter((st) => (st.status || 'Active') === 'Active').length;
    return { rows: [{ c }] };
  }

  // 2. deleteStudent dependency count
  if (q.includes('FROM "FeeBillsStudents"') && q.includes('FROM "PaymentsStudents"')) {
    const sid = String(params[0] ?? '');
    const billsCount = state.feeBills.filter((b) => linkedId(b.student) === sid).length;
    const paysCount = state.payments.filter((p) => linkedId(p.student) === sid).length;
    return { rows: [{ c: billsCount + paysCount }] };
  }

  // 3. saveStudent duplicate admission number check
  if (q.includes('LOWER("admissionNumber") = LOWER($1)')) {
    const adm = String(params[0] ?? '').toLowerCase();
    const rows = state.students
      .filter((st) => String(st.admissionNumber ?? '').toLowerCase() === adm)
      .map((st) => ({ id: st.id }));
    return { rows };
  }

  // 4. openingBalanceUsed
  if (q.includes('COALESCE(b."previousBalance", 0) > 0')) {
    const sid = String(params[0] ?? '');
    const c = state.feeBills.filter(
      (b) =>
        linkedId(b.student) === sid &&
        (b.billStatus || 'Active') !== 'Cancelled' &&
        Number(b.previousBalance ?? 0) > 0
    ).length;
    return { rows: [{ c }] };
  }

  // 5. sessions()
  if (q.includes('SELECT DISTINCT v AS "session"')) {
    const set = new Set<string>();
    state.students.forEach((r) => r.academicSession && set.add(String(r.academicSession)));
    state.feeBills.forEach((r) => r.academicSession && set.add(String(r.academicSession)));
    state.classFees.forEach((r) => r.academicSession && set.add(String(r.academicSession)));
    const rows = [...set].sort((a, b) => b.localeCompare(a)).map((session) => ({ session }));
    return { rows };
  }

  // 6. classes()
  if (q.includes('SELECT DISTINCT v AS "cls"')) {
    const set = new Set<string>();
    state.students.forEach((r) => r.class && set.add(String(r.class)));
    state.classFees.forEach((r) => r.class && set.add(String(r.class)));
    const rows = [...set].sort().map((cls) => ({ cls }));
    return { rows };
  }

  // 7. billedMonthKeys
  if (q.includes('AS "lineId"') && q.includes('FROM "BillMonths"')) {
    const sid = String(params[0] ?? '');
    const session = String(params[1] ?? '');
    const billMap = new Map(state.feeBills.map((b) => [b.id, b]));
    const rows = state.billMonths
      .map((m) => ({ m, b: billMap.get(linkedId(m.bill)) }))
      .filter(
        ({ m, b }) =>
          b &&
          linkedId(b.student) === sid &&
          String(m.academicSession ?? '') === session &&
          (b.billStatus || 'Active') !== 'Cancelled'
      )
      .sort((a, c) => String(a.b!.created_at ?? '').localeCompare(String(c.b!.created_at ?? '')) || a.b!.id.localeCompare(c.b!.id))
      .map(({ m, b }) => ({
        month: m.month,
        billNumber: b!.billNumber,
        lineId: m.id,
        createdAt: b!.created_at,
        billId: b!.id,
      }));
    return { rows };
  }

  // 8. fetchMonths
  if (q.includes('FROM "BillMonths" m JOIN "BillMonthsFeeBills"')) {
    const billIds = new Set(String(params[0] ?? '').split(',').filter(Boolean));
    const rows = state.billMonths
      .filter((m) => billIds.has(linkedId(m.bill)))
      .sort((a, b) => Number(a.monthOrder ?? 0) - Number(b.monthOrder ?? 0))
      .map((m) => ({
        billId: linkedId(m.bill),
        month: m.month,
        monthOrder: Number(m.monthOrder ?? 0),
        feeAmount: Number(m.feeAmount ?? 0),
        session: m.academicSession ?? '',
      }));
    return { rows };
  }

  // 9. fetchBills
  if (q.includes('FROM "FeeBills" b JOIN "FeeBillsStudents"')) {
    const excludeCancelled = q.includes("COALESCE(b.\"billStatus\", 'Active') <> 'Cancelled'");
    const billId = getParam(q, params, /b\.id::text = \$(\d+)/);
    const studentId = getParam(q, params, /s\.id::text = \$(\d+)/);
    const session = getParam(q, params, /b\."academicSession" = \$(\d+)/);
    const className = getParam(q, params, /s\."class" = \$(\d+)/);
    const month = getParam(q, params, /xm\."month" = \$(\d+)/);
    const search = getParam(q, params, /s\."studentName" ILIKE \$(\d+)/);

    const stMap = new Map(state.students.map((st) => [st.id, st]));

    let rows = state.feeBills
      .map((b) => {
        const sid = linkedId(b.student);
        const st = stMap.get(sid);
        if (!st) return null;
        const pays = state.payments.filter((p) => linkedId(p.bill) === b.id);
        const confirmed = pays
          .filter((p) => p.paymentStatus === 'Confirmed')
          .reduce((acc, p) => acc + Number(p.amount ?? 0), 0);
        const pending = pays
          .filter((p) => p.paymentStatus === 'Pending Verification')
          .reduce((acc, p) => acc + Number(p.amount ?? 0), 0);
        return {
          id: b.id,
          billNumber: b.billNumber ?? '',
          session: b.academicSession ?? '',
          billDate: b.billDate ?? '',
          monthsLabel: b.monthsLabel ?? '',
          monthsTotal: Number(b.monthsTotal ?? 0),
          previousBalance: Number(b.previousBalance ?? 0),
          totalDue: Number(b.totalDue ?? 0),
          billStatus: b.billStatus ?? 'Active',
          createdAt: b.created_at ?? '',
          notes: b.notes ?? '',
          studentId: st.id,
          studentName: st.studentName ?? '',
          admissionNumber: st.admissionNumber ?? '',
          className: st.class ?? '',
          paid: confirmed,
          pendingVerification: pending,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (excludeCancelled) rows = rows.filter((r) => r.billStatus !== 'Cancelled');
    if (billId) rows = rows.filter((r) => r.id === billId);
    if (studentId) rows = rows.filter((r) => r.studentId === studentId);
    if (session) rows = rows.filter((r) => r.session === session);
    if (className) rows = rows.filter((r) => r.className === className);
    if (month) {
      rows = rows.filter((r) =>
        state.billMonths.some((m) => linkedId(m.bill) === r.id && m.month === month)
      );
    }
    if (search) {
      rows = rows.filter((r) => ilike(r.studentName, search) || ilike(r.admissionNumber, search));
    }

    rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { rows };
  }

  // 10. fetchPayments
  if (q.includes('FROM "Payments" p JOIN "FeeBillsPayments"')) {
    const paymentId = getParam(q, params, /p\.id::text = \$(\d+)/);
    const billId = getParam(q, params, /b\.id::text = \$(\d+)/);
    const studentId = getParam(q, params, /s\.id::text = \$(\d+)/);
    const session = getParam(q, params, /b\."academicSession" = \$(\d+)/);
    const className = getParam(q, params, /s\."class" = \$(\d+)/);
    const method = getParam(q, params, /p\."paymentMethod" = \$(\d+)/);
    const status = getParam(q, params, /p\."paymentStatus" = \$(\d+)/);
    const from = getParam(q, params, /p\."paymentDate" >= \$(\d+)::date/);
    const to = getParam(q, params, /p\."paymentDate" < \(\$?(\d+)::date \+ 1\)/);
    const search = getParam(q, params, /s\."studentName" ILIKE \$(\d+)/);

    const billMap = new Map(state.feeBills.map((b) => [b.id, b]));
    const stMap = new Map(state.students.map((st) => [st.id, st]));

    let rows = state.payments
      .map((p) => {
        const b = billMap.get(linkedId(p.bill));
        if (!b) return null;
        const st = stMap.get(linkedId(b.student));
        if (!st) return null;
        return {
          id: p.id,
          receiptNumber: p.receiptNumber ?? '',
          amount: Number(p.amount ?? 0),
          paymentDate: String(p.paymentDate ?? '').slice(0, 10),
          paymentMethod: p.paymentMethod ?? '',
          transactionReference: p.transactionReference ?? '',
          paymentStatus: p.paymentStatus ?? '',
          notes: p.notes ?? '',
          verifiedAt: p.verifiedAt ?? '',
          recordedAt: p.created_at ?? '',
          billId: b.id,
          billNumber: b.billNumber ?? '',
          monthsLabel: b.monthsLabel ?? '',
          session: b.academicSession ?? '',
          studentId: st.id,
          studentName: st.studentName ?? '',
          admissionNumber: st.admissionNumber ?? '',
          className: st.class ?? '',
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (paymentId) rows = rows.filter((r) => r.id === paymentId);
    if (billId) rows = rows.filter((r) => r.billId === billId);
    if (studentId) rows = rows.filter((r) => r.studentId === studentId);
    if (session) rows = rows.filter((r) => r.session === session);
    if (className) rows = rows.filter((r) => r.className === className);
    if (method) rows = rows.filter((r) => r.paymentMethod === method);
    if (status) rows = rows.filter((r) => r.paymentStatus === status);
    if (from) rows = rows.filter((r) => r.paymentDate >= from);
    if (to) rows = rows.filter((r) => r.paymentDate <= to);
    if (search) {
      rows = rows.filter(
        (r) =>
          ilike(r.studentName, search) ||
          ilike(r.admissionNumber, search) ||
          ilike(r.receiptNumber, search)
      );
    }

    rows.sort(
      (a, b) =>
        String(b.paymentDate).localeCompare(String(a.paymentDate)) ||
        String(b.recordedAt).localeCompare(String(a.recordedAt))
    );
    return { rows };
  }

  // 11. listStudents
  if (q.includes('FROM "Students"')) {
    const search = getParam(q, params, /"studentName" ILIKE \$(\d+)/);
    const className = getParam(q, params, /"class" = \$(\d+)/);
    const session = getParam(q, params, /"academicSession" = \$(\d+)/);
    const status = getParam(q, params, /COALESCE\("status", 'Active'\) = \$(\d+)/);

    let rows = state.students.map((st) => ({
      id: st.id,
      studentName: st.studentName ?? '',
      admissionNumber: st.admissionNumber ?? '',
      className: st.class ?? '',
      academicSession: st.academicSession ?? '',
      fatherName: st.fatherName ?? '',
      motherName: st.motherName ?? '',
      phone: st.phone ?? '',
      address: st.address ?? '',
      dateOfBirth: st.dateOfBirth ?? '',
      admissionDate: st.admissionDate ?? '',
      monthlyFee: Number(st.monthlyFee ?? 0),
      openingBalance: Number(st.openingBalance ?? 0),
      status: st.status || 'Active',
    }));

    if (search) {
      rows = rows.filter(
        (r) =>
          ilike(r.studentName, search) ||
          ilike(r.admissionNumber, search) ||
          ilike(r.fatherName, search)
      );
    }
    if (className) rows = rows.filter((r) => r.className === className);
    if (session) rows = rows.filter((r) => r.academicSession === session);
    if (status) rows = rows.filter((r) => r.status === status);

    rows.sort((a, b) => String(a.studentName).localeCompare(String(b.studentName)));
    return { rows };
  }

  return { rows: [] };
}

export const zite = {
  admins: makeTable('admins', 'adm'),
  students: makeTable('students', 'stu'),
  classFees: makeTable('classFees', 'cf'),
  feeBills: makeTable('feeBills', 'bill'),
  billMonths: makeTable('billMonths', 'bm'),
  payments: makeTable('payments', 'pay'),
  externalFeeBills: makeTable('externalFeeBills', 'ext'),
  sql: runSql,
};

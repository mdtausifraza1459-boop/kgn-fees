import { createClient, type Client, type InValue } from '@libsql/client';
import { SEED_DATA } from './seed-data.ts';
import { ZiteError } from '../src/shims/zite-backend.ts';

let cachedClient: Client | null = null;
let cachedUrl = '';
let schemaPromise: Promise<void> | null = null;

function cleanEnv(name: string): string {
  return (process.env[name] ?? '').trim();
}

export function isTursoConfigured(): boolean {
  const url = cleanEnv('TURSO_DATABASE_URL');
  return url.length > 0 && /^(libsql|https|http|file):\/\//i.test(url);
}

/**
 * Used internally for server initialization and isolated unit tests (e.g. file:/tmp/test.db).
 */
export function overrideTursoClientForTest(client: Client | null): void {
  cachedClient = client;
  cachedUrl = client ? '__test__' : '';
  schemaPromise = null;
}

export function getTursoClient(): Client {
  if (cachedUrl === '__test__' && cachedClient) return cachedClient;

  const url = cleanEnv('TURSO_DATABASE_URL');
  const authToken = cleanEnv('TURSO_AUTH_TOKEN');
  if (!url) {
    throw new ZiteError({
      code: 'DATABASE_NOT_CONFIGURED',
      message: 'TURSO_DATABASE_URL is not configured',
      userFacingMessage: 'Turso database is not connected yet. Please add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Settings > Secrets.',
    });
  }
  if (!/^(libsql|https|http|file):\/\//i.test(url)) {
    throw new ZiteError({
      code: 'DATABASE_INVALID_URL',
      message: 'TURSO_DATABASE_URL must start with libsql:// or https://',
      userFacingMessage: 'Invalid Turso database URL format. It should start with libsql:// or https://.',
    });
  }
  if (!cachedClient || cachedUrl !== url) {
    cachedClient = createClient({
      url,
      authToken: authToken || undefined,
    });
    cachedUrl = url;
    schemaPromise = null;
  }
  return cachedClient;
}

export async function ensureSchema(): Promise<void> {
  if (schemaPromise) return schemaPromise;
  const db = getTursoClient();
  schemaPromise = (async () => {
    const statements = [
      `CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'Administrator',
        password_hash TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        user_ids TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS class_fees (
        id TEXT PRIMARY KEY,
        class TEXT NOT NULL,
        academicSession TEXT NOT NULL,
        monthlyFee REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_class_fees_lookup ON class_fees (LOWER(class), LOWER(academicSession))`,
      `CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        studentName TEXT NOT NULL,
        admissionNumber TEXT NOT NULL DEFAULT '',
        class TEXT NOT NULL,
        academicSession TEXT NOT NULL,
        fatherName TEXT NOT NULL DEFAULT '',
        motherName TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        dateOfBirth TEXT NOT NULL DEFAULT '',
        admissionDate TEXT NOT NULL DEFAULT '',
        monthlyFee REAL NOT NULL DEFAULT 0,
        openingBalance REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'Active',
        photoUrl TEXT NOT NULL DEFAULT '',
        photoFileId TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_students_class ON students (class)`,
      `CREATE INDEX IF NOT EXISTS idx_students_session ON students (academicSession)`,
      `CREATE INDEX IF NOT EXISTS idx_students_adm ON students (LOWER(admissionNumber))`,
      `CREATE TABLE IF NOT EXISTS fee_bills (
        id TEXT PRIMARY KEY,
        billNumber TEXT NOT NULL,
        student TEXT NOT NULL,
        academicSession TEXT NOT NULL,
        billDate TEXT NOT NULL DEFAULT '',
        monthsLabel TEXT NOT NULL DEFAULT '',
        monthsTotal REAL NOT NULL DEFAULT 0,
        previousBalance REAL NOT NULL DEFAULT 0,
        totalDue REAL NOT NULL DEFAULT 0,
        billStatus TEXT NOT NULL DEFAULT 'Active',
        notes TEXT NOT NULL DEFAULT '',
        createdBy TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_fee_bills_student ON fee_bills (student)`,
      `CREATE INDEX IF NOT EXISTS idx_fee_bills_session ON fee_bills (academicSession)`,
      `CREATE TABLE IF NOT EXISTS bill_months (
        id TEXT PRIMARY KEY,
        monthKey TEXT NOT NULL DEFAULT '',
        bill TEXT NOT NULL,
        student TEXT NOT NULL,
        academicSession TEXT NOT NULL,
        month TEXT NOT NULL,
        monthOrder INTEGER NOT NULL DEFAULT 0,
        feeAmount REAL NOT NULL DEFAULT 0,
        cancelled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_bill_months_bill ON bill_months (bill)`,
      `CREATE INDEX IF NOT EXISTS idx_bill_months_student_session ON bill_months (student, academicSession)`,
      `CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        receiptNumber TEXT NOT NULL,
        bill TEXT NOT NULL,
        student TEXT NOT NULL,
        amount REAL NOT NULL DEFAULT 0,
        paymentDate TEXT NOT NULL DEFAULT '',
        paymentMethod TEXT NOT NULL DEFAULT 'Cash',
        transactionReference TEXT NOT NULL DEFAULT '',
        paymentStatus TEXT NOT NULL DEFAULT 'Confirmed',
        notes TEXT NOT NULL DEFAULT '',
        verifiedBy TEXT NOT NULL DEFAULT '',
        verifiedAt TEXT NOT NULL DEFAULT '',
        recordedBy TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_payments_bill ON payments (bill)`,
      `CREATE INDEX IF NOT EXISTS idx_payments_student ON payments (student)`,
      `CREATE INDEX IF NOT EXISTS idx_payments_date ON payments (paymentDate)`,
      `CREATE TABLE IF NOT EXISTS external_fee_bills (
        id TEXT PRIMARY KEY,
        billNumber TEXT NOT NULL,
        student TEXT NOT NULL DEFAULT '',
        billDate TEXT NOT NULL DEFAULT '',
        items TEXT NOT NULL DEFAULT '[]',
        totalAmount REAL NOT NULL DEFAULT 0,
        amountPaid REAL NOT NULL DEFAULT 0,
        paymentMethod TEXT NOT NULL DEFAULT 'Cash',
        billStatus TEXT NOT NULL DEFAULT 'Active',
        notes TEXT NOT NULL DEFAULT '',
        editHistory TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_ext_bills_student ON external_fee_bills (student)`,
      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS oauth_sessions (
        session_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        email TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        picture TEXT NOT NULL DEFAULT '',
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_oauth_sessions_exp ON oauth_sessions (expires_at)`,
    ];
    for (const sql of statements) {
      await db.execute(sql);
    }

    // Safely migrate pre-existing Turso tables by adding any missing columns
    const ensureColumns: Array<{ table: string; columns: Array<{ name: string; ddl: string }> }> = [
      {
        table: 'admins',
        columns: [
          { name: 'name', ddl: `TEXT NOT NULL DEFAULT ''` },
          { name: 'role', ddl: `TEXT NOT NULL DEFAULT 'Administrator'` },
          { name: 'password_hash', ddl: `TEXT NOT NULL DEFAULT ''` },
          { name: 'is_active', ddl: `INTEGER NOT NULL DEFAULT 1` },
          { name: 'user_ids', ddl: `TEXT NOT NULL DEFAULT '[]'` },
        ],
      },
      {
        table: 'students',
        columns: [
          { name: 'photoUrl', ddl: `TEXT NOT NULL DEFAULT ''` },
          { name: 'photoFileId', ddl: `TEXT NOT NULL DEFAULT ''` },
        ],
      },
    ];

    for (const { table, columns } of ensureColumns) {
      const info = await db.execute(`PRAGMA table_info(${table})`);
      const existing = new Set(info.rows.map((r) => String(r.name ?? '').toLowerCase()));
      for (const col of columns) {
        if (!existing.has(col.name.toLowerCase())) {
          await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.ddl}`);
        }
      }
    }
  })().catch((err) => {
    schemaPromise = null;
    throw err;
  });
  return schemaPromise;
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  args: InValue[] = []
): Promise<T[]> {
  await ensureSchema();
  const res = await getTursoClient().execute({ sql, args });
  return res.rows.map((row) => ({ ...row }) as T);
}

export async function dbOne<T = Record<string, unknown>>(
  sql: string,
  args: InValue[] = []
): Promise<T | null> {
  const rows = await dbAll<T>(sql, args);
  return rows[0] ?? null;
}

export async function dbRun(sql: string, args: InValue[] = []): Promise<{ rowsAffected: number }> {
  await ensureSchema();
  const res = await getTursoClient().execute({ sql, args });
  return { rowsAffected: Number(res.rowsAffected ?? 0) };
}

export async function getSetting(key: string): Promise<string> {
  if (!isTursoConfigured() && cachedUrl !== '__test__') return '';
  try {
    const row = await dbOne<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [key]);
    return row?.value ? String(row.value) : '';
  } catch {
    return '';
  }
}

export async function setSetting(key: string, value: string): Promise<void> {
  await ensureSchema();
  await dbRun(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, new Date().toISOString()]
  );
}

function linkStr(v: unknown): string {
  if (Array.isArray(v)) return v[0] == null ? '' : String(v[0]);
  return v == null ? '' : String(v);
}

function textStr(v: unknown, fallback = ''): string {
  return v == null ? fallback : String(v);
}

function numVal(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export interface SeedResult {
  admins: number;
  classFees: number;
  students: number;
  feeBills: number;
  billMonths: number;
  payments: number;
  externalFeeBills: number;
}

/**
 * Idempotently imports all 7 CSV datasets from server/seed-data.ts into Turso.
 * Existing rows (by primary key id) are preserved untouched via INSERT OR IGNORE.
 */
export async function seedFromImportedData(): Promise<SeedResult> {
  await ensureSchema();
  const db = getTursoClient();
  const now = new Date().toISOString();

  const runChunked = async (
    rows: Record<string, unknown>[],
    toStmt: (r: Record<string, unknown>) => { sql: string; args: InValue[] }
  ): Promise<number> => {
    let inserted = 0;
    const chunkSize = 100;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize).map(toStmt);
      const results = await db.batch(chunk, 'write');
      for (const res of results) {
        inserted += Number(res.rowsAffected ?? 0);
      }
    }
    return inserted;
  };

  const admins = await runChunked(SEED_DATA.admins ?? [], (r) => ({
    sql: `INSERT OR IGNORE INTO admins (id, email, role, user_ids, created_at) VALUES (?, ?, ?, ?, ?)`,
    args: [
      textStr(r.id),
      textStr(r.email).trim().toLowerCase(),
      textStr(r.role, 'Administrator'),
      JSON.stringify(Array.isArray(r.user) ? r.user : r.user ? [r.user] : []),
      textStr(r.created_at, now),
    ],
  }));

  const classFees = await runChunked(SEED_DATA.classFees ?? [], (r) => ({
    sql: `INSERT OR IGNORE INTO class_fees (id, class, academicSession, monthlyFee, created_at) VALUES (?, ?, ?, ?, ?)`,
    args: [
      textStr(r.id),
      textStr(r.class).trim(),
      textStr(r.academicSession).trim(),
      numVal(r.monthlyFee),
      textStr(r.created_at, now),
    ],
  }));

  const students = await runChunked(SEED_DATA.students ?? [], (r) => ({
    sql: `INSERT OR IGNORE INTO students (
      id, studentName, admissionNumber, class, academicSession, fatherName, motherName,
      phone, address, dateOfBirth, admissionDate, monthlyFee, openingBalance, status,
      photoUrl, photoFileId, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?)`,
    args: [
      textStr(r.id),
      textStr(r.studentName).trim(),
      textStr(r.admissionNumber).trim(),
      textStr(r.class).trim(),
      textStr(r.academicSession).trim(),
      textStr(r.fatherName),
      textStr(r.motherName),
      textStr(r.phone),
      textStr(r.address),
      textStr(r.dateOfBirth),
      textStr(r.admissionDate),
      numVal(r.monthlyFee),
      numVal(r.openingBalance),
      textStr(r.status, 'Active'),
      textStr(r.created_at, now),
    ],
  }));

  const feeBills = await runChunked(SEED_DATA.feeBills ?? [], (r) => ({
    sql: `INSERT OR IGNORE INTO fee_bills (
      id, billNumber, student, academicSession, billDate, monthsLabel, monthsTotal,
      previousBalance, totalDue, billStatus, notes, createdBy, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      textStr(r.id),
      textStr(r.billNumber),
      linkStr(r.student),
      textStr(r.academicSession),
      textStr(r.billDate),
      textStr(r.monthsLabel),
      numVal(r.monthsTotal),
      numVal(r.previousBalance),
      numVal(r.totalDue),
      textStr(r.billStatus, 'Active'),
      textStr(r.notes),
      linkStr(r.createdBy),
      textStr(r.created_at, now),
    ],
  }));

  const billMonths = await runChunked(SEED_DATA.billMonths ?? [], (r) => ({
    sql: `INSERT OR IGNORE INTO bill_months (
      id, monthKey, bill, student, academicSession, month, monthOrder, feeAmount, cancelled, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      textStr(r.id),
      textStr(r.monthKey),
      linkStr(r.bill),
      linkStr(r.student),
      textStr(r.academicSession),
      textStr(r.month),
      Math.trunc(numVal(r.monthOrder)),
      numVal(r.feeAmount),
      r.cancelled ? 1 : 0,
      textStr(r.created_at, now),
    ],
  }));

  const payments = await runChunked(SEED_DATA.payments ?? [], (r) => ({
    sql: `INSERT OR IGNORE INTO payments (
      id, receiptNumber, bill, student, amount, paymentDate, paymentMethod,
      transactionReference, paymentStatus, notes, verifiedBy, verifiedAt, recordedBy, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      textStr(r.id),
      textStr(r.receiptNumber),
      linkStr(r.bill),
      linkStr(r.student),
      numVal(r.amount),
      textStr(r.paymentDate),
      textStr(r.paymentMethod, 'Cash'),
      textStr(r.transactionReference),
      textStr(r.paymentStatus, 'Confirmed'),
      textStr(r.notes),
      linkStr(r.verifiedBy),
      textStr(r.verifiedAt),
      linkStr(r.recordedBy),
      textStr(r.created_at, now),
    ],
  }));

  const externalFeeBills = await runChunked(SEED_DATA.externalFeeBills ?? [], (r) => ({
    sql: `INSERT OR IGNORE INTO external_fee_bills (
      id, billNumber, student, billDate, items, totalAmount, amountPaid,
      paymentMethod, billStatus, notes, editHistory, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      textStr(r.id),
      textStr(r.billNumber),
      linkStr(r.student),
      textStr(r.billDate),
      typeof r.items === 'string' ? r.items : JSON.stringify(r.items ?? []),
      numVal(r.totalAmount),
      numVal(r.amountPaid),
      textStr(r.paymentMethod, 'Cash'),
      textStr(r.billStatus, 'Active'),
      textStr(r.notes),
      textStr(r.editHistory),
      textStr(r.created_at, now),
    ],
  }));

  const syncFlag = await db.execute({
    sql: `SELECT value FROM app_settings WHERE key = ?`,
    args: ['sync_2026_12_22_applied'],
  });
  if (!syncFlag.rows.length) {
    await db.execute({
      sql: `UPDATE students SET status = 'Active' WHERE id = ? AND status = 'Inactive'`,
      args: ['ea14c2a2-b520-40fc-a055-0795ac9f67b5'],
    });
    await db.execute({
      sql: `INSERT INTO app_settings (key, value, updated_at)
            VALUES (?, '1', ?)
            ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
      args: ['sync_2026_12_22_applied', now],
    });
  }

  await db.execute({
    sql: `INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, '1', ?)
          ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
    args: ['seed_version_2026_12_22', now],
  });

  return { admins, classFees, students, feeBills, billMonths, payments, externalFeeBills };
}

/**
 * Automatically runs seedFromImportedData() once on server startup when Turso is
 * configured and seed_version_2026_12_22 has not yet been applied.
 */
export async function autoSeedTursoOnce(): Promise<{ skipped: boolean; inserted?: SeedResult; counts?: Record<string, number> }> {
  if (!isTursoConfigured() && cachedUrl !== '__test__') {
    return { skipped: true };
  }
  await ensureSchema();
  const db = getTursoClient();
  const flag = await db.execute({
    sql: `SELECT value FROM app_settings WHERE key = ?`,
    args: ['seed_version_2026_12_22'],
  });
  if (flag.rows.length > 0 && String(flag.rows[0]?.value ?? '') === '1') {
    return { skipped: true };
  }
  const inserted = await seedFromImportedData();
  const counts = await getTableCounts();
  return { skipped: false, inserted, counts };
}

export async function getTableCounts(): Promise<Record<string, number>> {
  await ensureSchema();
  const tables = ['admins', 'class_fees', 'students', 'fee_bills', 'bill_months', 'payments', 'external_fee_bills'] as const;
  const counts: Record<string, number> = {};
  for (const t of tables) {
    const row = await dbOne<{ c: number }>(`SELECT COUNT(*) AS c FROM ${t}`);
    counts[t] = Number(row?.c ?? 0);
  }
  return counts;
}

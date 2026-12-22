import { z } from 'zod';
import type { InValue } from '@libsql/client';
import { dbAll, dbOne, dbRun, ensureSchema } from './tursoDb.ts';
import {
  allocate,
  badRequest,
  classes,
  createBill,
  currentSession,
  fetchBills,
  fetchMonths,
  fetchPayments,
  isEmailAuthorizedAdmin,
  isSuperAdmin,
  makeNumber,
  MONTHS,
  newId,
  previewBill,
  requireAdmin,
  requireSuperAdmin,
  sessions,
  todayIST,
  type CtxUser,
} from './fees.ts';
import { hashPassword, PRIMARY_ADMIN_EMAIL } from './auth.ts';
import { ZiteError } from '../src/shims/zite-backend.ts';

const str = (v: unknown) => (v == null ? '' : String(v));
const r2 = (x: number) => Math.round(x * 100) / 100;

export interface RpcHandler {
  inputSchema: z.ZodTypeAny;
  execute: (input: any, user: CtxUser) => Promise<unknown>;
}

const optionalStr = z.string().optional();

export const RPC_HANDLERS: Record<string, RpcHandler> = {
  getMe: {
    inputSchema: z.object({}).passthrough(),
    execute: async (_input, user) => {
      if (!user?.email) {
        throw new ZiteError({ code: 'UNAUTHORIZED', message: 'Login required', userFacingMessage: 'Please sign in.' });
      }
      const isAdmin = await isEmailAuthorizedAdmin(user);
      const superAdmin = isSuperAdmin(user);
      return {
        isAdmin,
        isSuperAdmin: superAdmin,
        email: user.email,
        name: user.name ?? '',
        role: superAdmin ? 'Super Admin' : 'Administrator',
      };
    },
  },

  getOptions: {
    inputSchema: z.object({ token: optionalStr }).passthrough(),
    execute: async (_input, user) => {
      await requireAdmin(user);
      const cur = currentSession();
      const ss = await sessions();
      return {
        sessions: ss.includes(cur) ? ss : [cur, ...ss],
        classes: await classes(),
        currentSession: cur,
        months: MONTHS,
      };
    },
  },

  getFeeSettings: {
    inputSchema: z.object({ token: optionalStr }).passthrough(),
    execute: async (_input, user) => {
      await requireAdmin(user);
      await ensureSchema();
      const [feeRows, adminRows] = await Promise.all([
        dbAll<Record<string, unknown>>('SELECT id, class, academicSession, monthlyFee FROM class_fees'),
        dbAll<Record<string, unknown>>(
          'SELECT id, email, COALESCE(name, \'\') AS name, COALESCE(role, \'Administrator\') AS role, COALESCE(password_hash, \'\') AS password_hash, COALESCE(is_active, 1) AS is_active FROM admins ORDER BY created_at ASC'
        ),
      ]);
      const admins = adminRows.map((a) => {
        const email = str(a.email).trim().toLowerCase();
        const isPrimary = email === PRIMARY_ADMIN_EMAIL;
        return {
          id: str(a.id),
          email,
          name: str(a.name) || (isPrimary ? 'Primary Admin' : ''),
          role: isPrimary ? 'Super Admin' : str(a.role || 'Administrator'),
          hasPassword: isPrimary || str(a.password_hash).startsWith('scrypt$'),
          isPrimary,
          isActive: isPrimary || Number(a.is_active ?? 1) === 1,
        };
      });
      if (!admins.some((a) => a.isPrimary)) {
        admins.unshift({
          id: 'primary-admin',
          email: PRIMARY_ADMIN_EMAIL,
          name: 'Primary Admin',
          role: 'Super Admin',
          hasPassword: true,
          isPrimary: true,
          isActive: true,
        });
      }
      return {
        classFees: feeRows
          .map((f) => ({
            id: str(f.id),
            className: str(f.class),
            session: str(f.academicSession),
            monthlyFee: Number(f.monthlyFee ?? 0),
          }))
          .sort((a, b) => b.session.localeCompare(a.session) || a.className.localeCompare(b.className, undefined, { numeric: true })),
        admins,
      };
    },
  },

  saveClassFee: {
    inputSchema: z.object({
      token: optionalStr,
      id: optionalStr,
      className: z.string(),
      session: z.string(),
      monthlyFee: z.number(),
      remove: z.boolean().optional(),
    }),
    execute: async (input, user) => {
      await requireAdmin(user);
      if (input.remove && input.id) {
        await dbRun('DELETE FROM class_fees WHERE id = ?', [input.id]);
        return { success: true };
      }
      const cls = input.className.trim();
      const sess = input.session.trim();
      if (!cls || !sess || !(input.monthlyFee > 0)) {
        throw badRequest('Class, session and a positive fee are required.');
      }
      const existing = await dbOne<{ id: string }>(
        'SELECT id FROM class_fees WHERE LOWER(class) = LOWER(?) AND LOWER(academicSession) = LOWER(?) LIMIT 1',
        [cls, sess]
      );
      if (existing) {
        await dbRun('UPDATE class_fees SET class = ?, academicSession = ?, monthlyFee = ? WHERE id = ?', [
          cls,
          sess,
          input.monthlyFee,
          existing.id,
        ]);
      } else {
        await dbRun(
          'INSERT INTO class_fees (id, class, academicSession, monthlyFee, created_at) VALUES (?, ?, ?, ?, ?)',
          [newId('cf'), cls, sess, input.monthlyFee, new Date().toISOString()]
        );
      }
      return { success: true };
    },
  },

  manageAdmin: {
    inputSchema: z.object({
      token: optionalStr,
      email: optionalStr,
      name: optionalStr,
      password: optionalStr,
      role: z.enum(['Administrator', 'Staff']).optional(),
      updateId: optionalStr,
      removeId: optionalStr,
    }),
    execute: async (input, user) => {
      const actor = await requireSuperAdmin(user);
      await ensureSchema();
      const records = await dbAll<{ id: string; email: string }>('SELECT id, email FROM admins');

      if (input.removeId) {
        const target = records.find((r) => r.id === input.removeId);
        if (!target) throw badRequest('Account not found.');
        const targetEmail = target.email.trim().toLowerCase();
        if (targetEmail === PRIMARY_ADMIN_EMAIL || targetEmail === actor.email.toLowerCase()) {
          throw badRequest('The primary admin account cannot be removed.');
        }
        await dbRun('DELETE FROM admins WHERE id = ?', [target.id]);
        return { success: true };
      }

      if (input.updateId) {
        const target = records.find((r) => r.id === input.updateId);
        if (!target) throw badRequest('Account not found.');
        if (target.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL) {
          throw badRequest('Update the primary admin password via ADMIN_PASSWORD in Settings > Secrets.');
        }
        const pwd = (input.password ?? '').trim();
        if (pwd && pwd.length < 8) {
          throw badRequest('Password must be at least 8 characters long.');
        }
        if (pwd) {
          const passwordHash = await hashPassword(pwd);
          await dbRun('UPDATE admins SET password_hash = ?, name = COALESCE(NULLIF(?, \'\'), name), role = COALESCE(NULLIF(?, \'\'), role) WHERE id = ?', [
            passwordHash,
            (input.name ?? '').trim(),
            input.role ?? '',
            target.id,
          ]);
        } else {
          await dbRun('UPDATE admins SET name = COALESCE(NULLIF(?, \'\'), name), role = COALESCE(NULLIF(?, \'\'), role) WHERE id = ?', [
            (input.name ?? '').trim(),
            input.role ?? '',
            target.id,
          ]);
        }
        return { success: true };
      }

      const email = (input.email ?? '').trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw badRequest('Enter a valid email address.');
      if (email === PRIMARY_ADMIN_EMAIL) {
        throw badRequest('Primary admin already exists. Manage its password via ADMIN_PASSWORD in Settings > Secrets.');
      }
      const password = (input.password ?? '').trim();
      if (password.length < 8) {
        throw badRequest('Password must be at least 8 characters long.');
      }
      if (records.some((r) => r.email.trim().toLowerCase() === email)) {
        throw badRequest('An account with this email already exists. Use Reset Password to update it.');
      }
      const passwordHash = await hashPassword(password);
      await dbRun(
        'INSERT INTO admins (id, email, name, role, password_hash, is_active, user_ids, created_at) VALUES (?, ?, ?, ?, ?, 1, \'[]\', ?)',
        [
          newId('adm'),
          email,
          (input.name ?? '').trim(),
          input.role ?? 'Administrator',
          passwordHash,
          new Date().toISOString(),
        ]
      );
      return { success: true };
    },
  },

  listStudents: {
    inputSchema: z.object({
      token: optionalStr,
      search: optionalStr,
      className: optionalStr,
      session: optionalStr,
      status: optionalStr,
    }),
    execute: async (input, user) => {
      await requireAdmin(user);
      await ensureSchema();
      const where: string[] = [];
      const args: InValue[] = [];
      if (input.search) {
        const q = `%${input.search.trim().toLowerCase()}%`;
        where.push('(LOWER(studentName) LIKE ? OR LOWER(admissionNumber) LIKE ? OR LOWER(fatherName) LIKE ?)');
        args.push(q, q, q);
      }
      if (input.className) { where.push('LOWER(class) = LOWER(?)'); args.push(input.className); }
      if (input.session) { where.push('academicSession = ?'); args.push(input.session); }
      if (input.status) { where.push("COALESCE(status, 'Active') = ?"); args.push(input.status); }
      const rows = await dbAll<Record<string, unknown>>(
        `SELECT id, studentName, admissionNumber, class AS className, academicSession, fatherName, motherName,
          phone, address, dateOfBirth, admissionDate, COALESCE(monthlyFee, 0) AS monthlyFee,
          COALESCE(openingBalance, 0) AS openingBalance, COALESCE(status, 'Active') AS status,
          COALESCE(photoUrl, '') AS photoUrl
         FROM students
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY LOWER(studentName) ASC`,
        args
      );
      return {
        students: rows.map((r) => ({
          id: str(r.id),
          studentName: str(r.studentName),
          admissionNumber: str(r.admissionNumber),
          className: str(r.className),
          academicSession: str(r.academicSession),
          fatherName: str(r.fatherName),
          motherName: str(r.motherName),
          phone: str(r.phone),
          address: str(r.address),
          dateOfBirth: str(r.dateOfBirth).slice(0, 10),
          admissionDate: str(r.admissionDate).slice(0, 10),
          monthlyFee: Number(r.monthlyFee ?? 0),
          openingBalance: Number(r.openingBalance ?? 0),
          status: str(r.status),
          photoUrl: str(r.photoUrl),
        })),
      };
    },
  },

  saveStudent: {
    inputSchema: z.object({
      token: optionalStr,
      id: optionalStr,
      studentName: z.string(),
      admissionNumber: z.string(),
      className: z.string(),
      academicSession: z.string(),
      fatherName: z.string(),
      motherName: z.string(),
      phone: z.string(),
      address: z.string(),
      dateOfBirth: z.string(),
      admissionDate: z.string(),
      monthlyFee: z.number(),
      openingBalance: z.number(),
      status: z.string(),
      photoUrl: optionalStr,
    }),
    execute: async (input, user) => {
      await requireAdmin(user);
      const adm = input.admissionNumber.trim();
      if (!input.studentName.trim()) throw badRequest('Student name is required.');
      if (!input.className.trim()) throw badRequest('Class is required.');
      if (!input.academicSession.trim()) throw badRequest('Academic session is required.');
      if (input.monthlyFee < 0 || input.openingBalance < 0) throw badRequest('Amounts cannot be negative.');
      if (adm) {
        const dups = await dbAll<{ id: string }>(
          'SELECT id FROM students WHERE LOWER(admissionNumber) = LOWER(?) LIMIT 5',
          [adm]
        );
        if (dups.some((r) => r.id !== input.id)) {
          throw badRequest(`Admission number ${adm} already belongs to another student.`);
        }
      }
      if (input.id) {
        await dbRun(
          `UPDATE students SET
            studentName = ?, admissionNumber = ?, class = ?, academicSession = ?,
            fatherName = ?, motherName = ?, phone = ?, address = ?,
            dateOfBirth = ?, admissionDate = ?, monthlyFee = ?, openingBalance = ?, status = ?
           WHERE id = ?`,
          [
            input.studentName.trim(), adm, input.className.trim(), input.academicSession.trim(),
            input.fatherName.trim(), input.motherName.trim(), input.phone.trim(), input.address.trim(),
            input.dateOfBirth || '', input.admissionDate || '',
            input.monthlyFee, input.openingBalance, input.status || 'Active',
            input.id,
          ]
        );
        return { id: input.id };
      }
      const id = newId('stu');
      await dbRun(
        `INSERT INTO students (
          id, studentName, admissionNumber, class, academicSession, fatherName, motherName,
          phone, address, dateOfBirth, admissionDate, monthlyFee, openingBalance, status,
          photoUrl, photoFileId, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?)`,
        [
          id, input.studentName.trim(), adm, input.className.trim(), input.academicSession.trim(),
          input.fatherName.trim(), input.motherName.trim(), input.phone.trim(), input.address.trim(),
          input.dateOfBirth || '', input.admissionDate || '',
          input.monthlyFee, input.openingBalance, input.status || 'Active',
          new Date().toISOString(),
        ]
      );
      return { id };
    },
  },

  deleteStudent: {
    inputSchema: z.object({ token: optionalStr, id: z.string() }),
    execute: async (input, user) => {
      await requireAdmin(user);
      const counts = await dbOne<{ c: number }>(
        `SELECT (SELECT COUNT(*) FROM fee_bills WHERE student = ?) + (SELECT COUNT(*) FROM payments WHERE student = ?) AS c`,
        [input.id, input.id]
      );
      if (Number(counts?.c ?? 0) > 0) {
        throw badRequest('This student has fee history and cannot be deleted. Mark them Inactive instead.');
      }
      await dbRun('DELETE FROM students WHERE id = ?', [input.id]);
      return { success: true };
    },
  },

  feeDashboard: {
    inputSchema: z.object({ token: optionalStr, session: optionalStr }),
    execute: async (input, user) => {
      await requireAdmin(user);
      const today = todayIST();
      const [bills, pays, awaiting, stRow] = await Promise.all([
        fetchBills({ session: input.session }),
        fetchPayments({ session: input.session, status: 'Confirmed' }),
        fetchPayments({ session: input.session, status: 'Pending Verification' }),
        dbOne<{ c: number }>(`SELECT COUNT(*) AS c FROM students WHERE COALESCE(status, 'Active') = 'Active'`),
      ]);
      const classMap = new Map<string, { billed: number; collected: number; outstanding: number }>();
      bills.forEach((b) => {
        const key = b.className || '—';
        const c = classMap.get(key) ?? { billed: 0, collected: 0, outstanding: 0 };
        c.billed += b.totalDue;
        c.collected += b.paid;
        c.outstanding += b.remaining;
        classMap.set(key, c);
      });
      return {
        students: Number(stRow?.c ?? 0),
        billed: r2(bills.reduce((a, b) => a + b.totalDue, 0)),
        collected: r2(pays.reduce((a, p) => a + p.amount, 0)),
        outstanding: r2(bills.reduce((a, b) => a + b.remaining, 0)),
        thisMonth: r2(pays.filter((p) => p.paymentDate.slice(0, 7) === today.slice(0, 7)).reduce((a, p) => a + p.amount, 0)),
        awaitingCount: awaiting.length,
        billCounts: {
          paid: bills.filter((b) => b.status === 'Paid').length,
          partial: bills.filter((b) => b.status === 'Partially Paid').length,
          pending: bills.filter((b) => b.status === 'Pending').length,
        },
        byClass: [...classMap.entries()]
          .map(([className, v]) => ({
            className,
            billed: r2(v.billed),
            collected: r2(v.collected),
            outstanding: r2(v.outstanding),
          }))
          .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true })),
        recent: pays.slice(0, 8),
      };
    },
  },

  previewBill: {
    inputSchema: z.object({ token: optionalStr, studentId: z.string(), session: z.string(), months: z.array(z.string()) }),
    execute: async (input, user) => {
      await requireAdmin(user);
      return previewBill(input.studentId, input.session, input.months);
    },
  },

  generateBill: {
    inputSchema: z.object({
      token: optionalStr,
      studentId: z.string(),
      session: z.string(),
      months: z.array(z.string()),
      billDate: optionalStr,
      notes: optionalStr,
    }),
    execute: async (input, user) => {
      const actor = await requireAdmin(user);
      if (!input.session.trim()) throw badRequest('Academic session is required.');
      if (input.months.length === 0) throw badRequest('Select at least one month.');
      return createBill(input.studentId, input.session.trim(), input.months, input.billDate || todayIST(), input.notes ?? '', actor.id);
    },
  },

  generateClassBills: {
    inputSchema: z.object({
      token: optionalStr,
      className: z.string(),
      session: z.string(),
      months: z.array(z.string()),
      billDate: optionalStr,
    }),
    execute: async (input, user) => {
      const actor = await requireAdmin(user);
      if (!input.className || !input.session || input.months.length === 0) {
        throw badRequest('Class, session and months are required.');
      }
      const active = await dbAll<{ id: string; studentName: string }>(
        `SELECT id, studentName FROM students WHERE LOWER(class) = LOWER(?) AND COALESCE(status, 'Active') <> 'Inactive'`,
        [input.className]
      );
      const results: { studentName: string; outcome: string }[] = [];
      let created = 0;
      for (const st of active) {
        try {
          const r = await createBill(st.id, input.session, input.months, input.billDate || todayIST(), '', actor.id);
          created++;
          results.push({
            studentName: st.studentName,
            outcome: `Bill ${r.billNumber}${r.skipped.length ? ` (skipped ${r.skipped.join(', ')})` : ''}`,
          });
        } catch (e) {
          const msg = (e as { userFacingMessage?: string }).userFacingMessage ?? (e as Error).message;
          results.push({ studentName: st.studentName, outcome: `Skipped: ${msg}` });
        }
      }
      return { created, skipped: active.length - created, results };
    },
  },

  listBills: {
    inputSchema: z.object({
      token: optionalStr,
      session: optionalStr,
      className: optionalStr,
      month: optionalStr,
      search: optionalStr,
      status: optionalStr,
      studentId: optionalStr,
    }),
    execute: async (input, user) => {
      await requireAdmin(user);
      const bills = await fetchBills({ ...input, includeCancelled: input.status === 'Cancelled' || input.status === 'All' });
      return { bills: input.status && input.status !== 'All' ? bills.filter((b) => b.status === input.status) : bills };
    },
  },

  getBill: {
    inputSchema: z.object({ token: optionalStr, billId: z.string() }),
    execute: async (input, user) => {
      await requireAdmin(user);
      const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
      if (!bill) throw badRequest('Bill not found.');
      const months = await fetchMonths([bill.id]);
      const alloc =
        bill.status === 'Cancelled'
          ? months.map((m, i) => ({
              ...bill,
              billId: bill.id,
              month: m.month,
              monthOrder: m.monthOrder,
              feeDue: m.feeAmount,
              previousBalance: i === 0 ? bill.previousBalance : 0,
              totalDue: m.feeAmount + (i === 0 ? bill.previousBalance : 0),
              paid: 0,
              remaining: 0,
              status: 'Cancelled',
            }))
          : allocate([bill], months);
      const st = await dbOne<{ fatherName: string; phone: string; address: string }>(
        'SELECT fatherName, phone, address FROM students WHERE id = ?',
        [bill.studentId]
      );
      return {
        bill,
        months: alloc.map((a) => ({
          billId: a.billId, billNumber: a.billNumber, month: a.month, monthOrder: a.monthOrder, session: a.session,
          studentId: a.studentId, studentName: a.studentName, admissionNumber: a.admissionNumber, className: a.className,
          feeDue: a.feeDue, previousBalance: a.previousBalance, totalDue: a.totalDue, paid: a.paid, remaining: a.remaining, status: a.status,
        })),
        payments: await fetchPayments({ billId: bill.id }),
        student: { fatherName: st?.fatherName ?? '', phone: st?.phone ?? '', address: st?.address ?? '' },
      };
    },
  },

  cancelBill: {
    inputSchema: z.object({ token: optionalStr, billId: z.string(), reason: z.string() }),
    execute: async (input, user) => {
      const actor = await requireAdmin(user);
      const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
      if (!bill) throw badRequest('Bill not found.');
      if (bill.status === 'Cancelled') throw badRequest('Bill is already cancelled.');
      const pays = await fetchPayments({ billId: bill.id });
      if (pays.some((p) => p.paymentStatus === 'Confirmed' || p.paymentStatus === 'Pending Verification')) {
        throw badRequest('This bill has payments recorded. Reject or cancel those payments first.');
      }
      const nextNotes = `${bill.notes ? `${bill.notes}\n` : ''}Cancelled by ${actor.email}: ${input.reason}`;
      await dbRun(`UPDATE fee_bills SET billStatus = 'Cancelled', notes = ? WHERE id = ?`, [nextNotes, bill.id]);
      return { success: true };
    },
  },

  getLedger: {
    inputSchema: z.object({ token: optionalStr, studentId: z.string(), session: optionalStr }),
    execute: async (input, user) => {
      await requireAdmin(user);
      const st = await dbOne<Record<string, unknown>>('SELECT * FROM students WHERE id = ?', [input.studentId]);
      if (!st) throw badRequest('Student not found.');
      const bills = await fetchBills({ studentId: str(st.id), session: input.session, includeCancelled: true });
      const active = bills.filter((b) => b.status !== 'Cancelled');
      const months = allocate(active, await fetchMonths(active.map((b) => b.id))).sort(
        (a, b) => a.session.localeCompare(b.session) || a.monthOrder - b.monthOrder
      );
      const payments = await fetchPayments({ studentId: str(st.id), session: input.session });
      return {
        student: {
          id: str(st.id),
          studentName: str(st.studentName),
          admissionNumber: str(st.admissionNumber),
          className: str(st.class),
          academicSession: str(st.academicSession),
          fatherName: str(st.fatherName),
          motherName: str(st.motherName),
          phone: str(st.phone),
          address: str(st.address),
          dateOfBirth: str(st.dateOfBirth).slice(0, 10),
          admissionDate: str(st.admissionDate).slice(0, 10),
          monthlyFee: Number(st.monthlyFee ?? 0),
          openingBalance: Number(st.openingBalance ?? 0),
          status: str(st.status || 'Active'),
          photoUrl: str(st.photoUrl),
        },
        bills,
        months,
        payments,
        totals: {
          totalDue: r2(active.reduce((a, b) => a + b.totalDue, 0)),
          totalPaid: r2(active.reduce((a, b) => a + b.paid, 0)),
          outstanding: r2(active.reduce((a, b) => a + b.remaining, 0)),
          previousBalance: r2(active.reduce((a, b) => a + b.previousBalance, 0)),
          pendingVerification: r2(active.reduce((a, b) => a + b.pendingVerification, 0)),
        },
      };
    },
  },

  recordPayment: {
    inputSchema: z.object({
      token: optionalStr,
      billId: z.string(),
      amount: z.number(),
      paymentDate: optionalStr,
      paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer']),
      transactionReference: optionalStr,
      notes: optionalStr,
      verified: z.boolean().optional(),
    }),
    execute: async (input, user) => {
      const actor = await requireAdmin(user);
      const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
      if (!bill) throw badRequest('Bill not found.');
      if (bill.status === 'Cancelled') throw badRequest('Cannot record payment on a cancelled bill.');
      const amount = r2(input.amount);
      if (!(amount > 0)) throw badRequest('Amount must be greater than zero.');
      const open = r2(bill.totalDue - bill.paid - bill.pendingVerification);
      if (amount > open + 0.001) {
        throw badRequest(
          `Amount exceeds the remaining balance of ₹${open.toFixed(2)}${
            bill.pendingVerification ? ' (including payments awaiting verification)' : ''
          }.`
        );
      }
      const ref = (input.transactionReference ?? '').trim();
      if (input.paymentMethod !== 'Cash' && !ref) {
        throw badRequest('Transaction reference is required for UPI and bank transfer.');
      }
      const confirmed = input.paymentMethod === 'Cash' || input.verified === true;
      const paymentId = newId('pay');
      const receiptNumber = makeNumber('KGN-R');
      const now = new Date().toISOString();
      await dbRun(
        `INSERT INTO payments (
          id, receiptNumber, bill, student, amount, paymentDate, paymentMethod,
          transactionReference, paymentStatus, notes, verifiedBy, verifiedAt, recordedBy, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          paymentId, receiptNumber, bill.id, bill.studentId, amount,
          input.paymentDate || todayIST(), input.paymentMethod, ref,
          confirmed ? 'Confirmed' : 'Pending Verification',
          input.notes ?? '', confirmed ? actor.id : '', confirmed ? now : '', actor.id, now,
        ]
      );
      const [after] = await fetchBills({ billId: bill.id, includeCancelled: true });
      if (after && after.paid + after.pendingVerification > after.totalDue + 0.001) {
        await dbRun(
          `UPDATE payments SET paymentStatus = 'Cancelled', notes = 'Auto-cancelled: simultaneous entry exceeded bill total.' WHERE id = ?`,
          [paymentId]
        );
        throw badRequest('Another payment was recorded at the same time and the bill would be over-paid. Please refresh.');
      }
      return { paymentId, receiptNumber, paymentStatus: confirmed ? 'Confirmed' : 'Pending Verification' };
    },
  },

  verifyPayment: {
    inputSchema: z.object({
      token: optionalStr,
      paymentId: z.string(),
      action: z.enum(['Confirm', 'Reject', 'Cancel']),
      reason: optionalStr,
    }),
    execute: async (input, user) => {
      const actor = await requireAdmin(user);
      const [p] = await fetchPayments({ paymentId: input.paymentId });
      if (!p) throw badRequest('Payment not found.');
      if (input.action !== 'Cancel' && p.paymentStatus !== 'Pending Verification') {
        throw badRequest('Only payments awaiting verification can be confirmed or rejected.');
      }
      if (input.action === 'Cancel' && (p.paymentStatus === 'Cancelled' || p.paymentStatus === 'Rejected')) {
        throw badRequest('Payment is already void.');
      }
      if (input.action === 'Confirm') {
        const [bill] = await fetchBills({ billId: p.billId, includeCancelled: true });
        if (bill && bill.paid + p.amount > bill.totalDue + 0.001) {
          throw badRequest('Confirming would exceed the bill total.');
        }
      }
      const status = input.action === 'Confirm' ? 'Confirmed' : input.action === 'Reject' ? 'Rejected' : 'Cancelled';
      const note = input.reason ? `${p.notes ? `${p.notes}\n` : ''}${status} by ${actor.email}: ${input.reason}` : p.notes;
      await dbRun(
        `UPDATE payments SET paymentStatus = ?, verifiedBy = ?, verifiedAt = ?, notes = ? WHERE id = ?`,
        [status, actor.id, new Date().toISOString(), note, p.id]
      );
      return { paymentStatus: status };
    },
  },

  listPayments: {
    inputSchema: z.object({
      token: optionalStr,
      session: optionalStr,
      className: optionalStr,
      method: optionalStr,
      status: optionalStr,
      from: optionalStr,
      to: optionalStr,
      search: optionalStr,
      paymentId: optionalStr,
    }),
    execute: async (input, user) => {
      await requireAdmin(user);
      return { payments: await fetchPayments(input) };
    },
  },

  collectionReport: {
    inputSchema: z.object({
      token: optionalStr,
      session: optionalStr,
      month: optionalStr,
      from: optionalStr,
      to: optionalStr,
      className: optionalStr,
      method: optionalStr,
    }),
    execute: async (input, user) => {
      await requireAdmin(user);
      let from = input.from;
      let to = input.to;
      if (!from && !to && input.month) {
        const [y, m] = input.month.split('-').map(Number);
        from = `${input.month}-01`;
        to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      }
      const base = { session: input.session, className: input.className, method: input.method, from, to };
      const [confirmed, awaiting, bills] = await Promise.all([
        fetchPayments({ ...base, status: 'Confirmed' }),
        fetchPayments({ ...base, status: 'Pending Verification' }),
        fetchBills({ session: input.session, className: input.className }),
      ]);
      const sum = (arr: typeof confirmed) => r2(arr.reduce((a, p) => a + p.amount, 0));
      return {
        totals: {
          total: sum(confirmed),
          cash: sum(confirmed.filter((p) => p.paymentMethod === 'Cash')),
          upi: sum(confirmed.filter((p) => p.paymentMethod === 'UPI')),
          bank: sum(confirmed.filter((p) => p.paymentMethod === 'Bank Transfer')),
          transactions: confirmed.length,
          students: new Set(confirmed.map((p) => p.studentId)).size,
          outstanding: r2(bills.reduce((a, b) => a + b.remaining, 0)),
          awaitingVerification: sum(awaiting),
          awaitingCount: awaiting.length,
        },
        payments: confirmed,
      };
    },
  },

  pendingReport: {
    inputSchema: z.object({
      token: optionalStr,
      session: optionalStr,
      className: optionalStr,
      month: optionalStr,
      search: optionalStr,
    }),
    execute: async (input, user) => {
      await requireAdmin(user);
      const bills = (await fetchBills({ session: input.session, className: input.className, search: input.search })).filter(
        (b) => b.remaining > 0
      );
      let rows = allocate(bills, await fetchMonths(bills.map((b) => b.id))).filter((r) => r.remaining > 0);
      if (input.month) rows = rows.filter((r) => r.month === input.month);
      rows.sort(
        (a, b) =>
          a.className.localeCompare(b.className, undefined, { numeric: true }) ||
          a.studentName.localeCompare(b.studentName) ||
          a.monthOrder - b.monthOrder
      );
      return {
        rows,
        totals: {
          outstanding: r2(rows.reduce((a, r) => a + r.remaining, 0)),
          students: new Set(rows.map((r) => r.studentId)).size,
          unpaid: rows.filter((r) => r.status === 'Pending').length,
          partial: rows.filter((r) => r.status === 'Partially Paid').length,
        },
      };
    },
  },

  listExternalFees: {
    inputSchema: z.object({ id: optionalStr, studentId: optionalStr, search: optionalStr }),
    execute: async (input, user) => {
      await requireAdmin(user);
      await ensureSchema();
      const [extRows, studentRows] = await Promise.all([
        dbAll<Record<string, unknown>>('SELECT * FROM external_fee_bills ORDER BY billDate DESC, created_at DESC'),
        dbAll<Record<string, unknown>>('SELECT id, studentName, admissionNumber, class, fatherName FROM students'),
      ]);
      const sMap = new Map(studentRows.map((s) => [str(s.id), s]));
      const q = input.search?.trim().toLowerCase();
      const bills = extRows
        .filter((r) => !input.id || str(r.id) === input.id)
        .map((r) => {
          const sid = str(r.student);
          const s = sMap.get(sid);
          let items: { name: string; amount: number }[] = [];
          try {
            items = JSON.parse(str(r.items) || '[]');
          } catch {
            items = [];
          }
          const total = Number(r.totalAmount ?? 0);
          const paid = Number(r.amountPaid ?? 0);
          const cancelled = str(r.billStatus) === 'Cancelled';
          return {
            id: str(r.id),
            billNumber: str(r.billNumber),
            billDate: str(r.billDate).slice(0, 10),
            studentId: sid,
            studentName: s ? str(s.studentName) : '—',
            admissionNumber: s ? str(s.admissionNumber) : '',
            className: s ? str(s.class) : '',
            fatherName: s ? str(s.fatherName) : '',
            items,
            totalAmount: total,
            amountPaid: paid,
            balance: cancelled ? 0 : Math.max(0, r2(total - paid)),
            paymentMethod: str(r.paymentMethod),
            status: cancelled ? 'Cancelled' : paid >= total ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Pending',
            notes: str(r.notes),
            editHistory: str(r.editHistory),
          };
        })
        .filter((b) => !input.studentId || b.studentId === input.studentId)
        .filter((b) => !q || `${b.studentName} ${b.admissionNumber} ${b.billNumber} ${b.className}`.toLowerCase().includes(q))
        .sort((a, b) => b.billDate.localeCompare(a.billDate));
      return { bills };
    },
  },

  saveExternalFee: {
    inputSchema: z.object({
      id: optionalStr,
      cancel: z.boolean().optional(),
      studentId: optionalStr,
      billDate: optionalStr,
      items: z.array(z.object({ name: z.string(), amount: z.number() })).optional(),
      amountPaid: z.number().optional(),
      paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer']).optional(),
      notes: optionalStr,
    }),
    execute: async (input, user) => {
      const actor = await requireAdmin(user);
      const stamp = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} — ${actor.email}`;
      if (input.id && input.cancel) {
        const cur = await dbOne<{ editHistory: string }>('SELECT editHistory FROM external_fee_bills WHERE id = ?', [input.id]);
        if (!cur) throw badRequest('Bill not found.');
        await dbRun(`UPDATE external_fee_bills SET billStatus = 'Cancelled', editHistory = ? WHERE id = ?`, [
          `${cur.editHistory ? cur.editHistory + '\n' : ''}${stamp}: cancelled`,
          input.id,
        ]);
        return { id: input.id };
      }
      const items = (input.items ?? [])
        .filter((i) => i.name.trim() && i.amount > 0)
        .map((i) => ({ name: i.name.trim(), amount: r2(i.amount) }));
      if (!input.studentId) throw badRequest('Please select a student.');
      if (items.length === 0) throw badRequest('Add at least one item with an amount.');
      const total = r2(items.reduce((s, i) => s + i.amount, 0));
      const paid = Math.max(0, input.amountPaid ?? 0);
      if (paid > total) throw badRequest('Amount paid cannot be more than the total.');
      if (input.id) {
        const cur = await dbOne<Record<string, unknown>>('SELECT * FROM external_fee_bills WHERE id = ?', [input.id]);
        if (!cur) throw badRequest('Bill not found.');
        if (str(cur.billStatus) === 'Cancelled') throw badRequest('A cancelled bill cannot be edited.');
        const change = `${stamp}: edited (total ${Number(cur.totalAmount ?? 0)} → ${total}, paid ${Number(cur.amountPaid ?? 0)} → ${paid})`;
        await dbRun(
          `UPDATE external_fee_bills SET student = ?, billDate = ?, items = ?, totalAmount = ?, amountPaid = ?, paymentMethod = ?, notes = ?, editHistory = ? WHERE id = ?`,
          [
            input.studentId, input.billDate || todayIST(), JSON.stringify(items), total, paid,
            input.paymentMethod ?? 'Cash', input.notes ?? '',
            `${cur.editHistory ? str(cur.editHistory) + '\n' : ''}${change}`,
            input.id,
          ]
        );
        return { id: input.id };
      }
      const id = newId('ext');
      await dbRun(
        `INSERT INTO external_fee_bills (
          id, billNumber, student, billDate, items, totalAmount, amountPaid,
          paymentMethod, billStatus, notes, editHistory, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)`,
        [
          id, makeNumber('KGN-X'), input.studentId, input.billDate || todayIST(),
          JSON.stringify(items), total, paid, input.paymentMethod ?? 'Cash', input.notes ?? '',
          `${stamp}: created (total ${total}, paid ${paid})`,
          new Date().toISOString(),
        ]
      );
      return { id };
    },
  },
};

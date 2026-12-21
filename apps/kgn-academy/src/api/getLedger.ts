import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, fetchBills, fetchMonths, fetchPayments, allocate, badRequest } from '../server/fees';
import { billSchema, monthAllocSchema, paymentSchema, studentSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Builds a student fee ledger with month-wise balances and payment history',
  inputSchema: z.object({ token: z.string().optional(), studentId: z.string(), session: z.string().optional() }),
  outputSchema: z.object({
    student: studentSchema, bills: z.array(billSchema), months: z.array(monthAllocSchema), payments: z.array(paymentSchema),
    totals: z.object({ totalDue: z.number(), totalPaid: z.number(), outstanding: z.number(), previousBalance: z.number(), pendingVerification: z.number() }),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const st = await zite.students.findOne({ id: input.studentId });
    if (!st) throw badRequest('Student not found.');
    const bills = await fetchBills({ studentId: st.id, session: input.session, includeCancelled: true });
    const active = bills.filter((b) => b.status !== 'Cancelled');
    const months = allocate(active, await fetchMonths(active.map((b) => b.id)))
      .sort((a, b) => a.session.localeCompare(b.session) || a.monthOrder - b.monthOrder);
    const payments = (await fetchPayments({ studentId: st.id, session: input.session }));
    const r2 = (x: number) => Math.round(x * 100) / 100;
    return {
      student: {
        id: st.id, studentName: st.studentName ?? '', admissionNumber: st.admissionNumber ?? '', className: st.class ?? '',
        academicSession: st.academicSession ?? '', fatherName: st.fatherName ?? '', motherName: st.motherName ?? '', phone: st.phone ?? '',
        address: st.address ?? '', dateOfBirth: st.dateOfBirth ?? '', admissionDate: st.admissionDate ?? '',
        monthlyFee: Number(st.monthlyFee ?? 0), openingBalance: Number(st.openingBalance ?? 0), status: st.status ?? 'Active',
      },
      bills, months, payments,
      totals: {
        totalDue: r2(active.reduce((a, b) => a + b.totalDue, 0)),
        totalPaid: r2(active.reduce((a, b) => a + b.paid, 0)),
        outstanding: r2(active.reduce((a, b) => a + b.remaining, 0)),
        previousBalance: r2(active.reduce((a, b) => a + b.previousBalance, 0)),
        pendingVerification: r2(active.reduce((a, b) => a + b.pendingVerification, 0)),
      },
    };
  },
});

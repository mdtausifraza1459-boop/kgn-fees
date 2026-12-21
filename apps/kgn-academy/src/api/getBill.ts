import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, fetchBills, fetchMonths, fetchPayments, allocate, badRequest } from '../server/fees';
import { billSchema, monthAllocSchema, paymentSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Gets one fee bill with month breakdown and payment history',
  inputSchema: z.object({ token: z.string().optional(), billId: z.string() }),
  outputSchema: z.object({
    bill: billSchema, months: z.array(monthAllocSchema), payments: z.array(paymentSchema),
    student: z.object({ fatherName: z.string(), phone: z.string(), address: z.string() }),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
    if (!bill) throw badRequest('Bill not found.');
    const months = await fetchMonths([bill.id]);
    const alloc = bill.status === 'Cancelled'
      ? months.map((m, i) => ({ ...bill, billId: bill.id, month: m.month, monthOrder: m.monthOrder, feeDue: m.feeAmount, previousBalance: i === 0 ? bill.previousBalance : 0, totalDue: m.feeAmount + (i === 0 ? bill.previousBalance : 0), paid: 0, remaining: 0, status: 'Cancelled' }))
      : allocate([bill], months);
    const st = await zite.students.findOne({ id: bill.studentId });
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
});

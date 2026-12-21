import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, fetchPayments, fetchBills } from '../server/fees';
import { paymentSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Monthly collection report computed only from confirmed payment transactions',
  inputSchema: z.object({ token: z.string().optional(),
    session: z.string().optional(), month: z.string().optional(), from: z.string().optional(), to: z.string().optional(),
    className: z.string().optional(), method: z.string().optional(),
  }),
  outputSchema: z.object({
    totals: z.object({
      total: z.number(), cash: z.number(), upi: z.number(), bank: z.number(), transactions: z.number(), students: z.number(),
      outstanding: z.number(), awaitingVerification: z.number(), awaitingCount: z.number(),
    }),
    payments: z.array(paymentSchema),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    // month = calendar collection month "YYYY-MM"; an explicit date range takes priority.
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
    // Each payment row is one transaction linked to exactly one bill, so a
    // multi-month payment is counted once.
    const sum = (arr: typeof confirmed) => Math.round(arr.reduce((a, p) => a + p.amount, 0) * 100) / 100;
    return {
      totals: {
        total: sum(confirmed),
        cash: sum(confirmed.filter((p) => p.paymentMethod === 'Cash')),
        upi: sum(confirmed.filter((p) => p.paymentMethod === 'UPI')),
        bank: sum(confirmed.filter((p) => p.paymentMethod === 'Bank Transfer')),
        transactions: confirmed.length,
        students: new Set(confirmed.map((p) => p.studentId)).size,
        outstanding: Math.round(bills.reduce((a, b) => a + b.remaining, 0) * 100) / 100,
        awaitingVerification: sum(awaiting), awaitingCount: awaiting.length,
      },
      payments: confirmed,
    };
  },
});

import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, fetchBills, fetchPayments, todayIST } from '../server/fees';
import { paymentSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Fee dashboard summary for a session',
  inputSchema: z.object({ token: z.string().optional(), session: z.string().optional() }),
  outputSchema: z.object({
    students: z.number(), billed: z.number(), collected: z.number(), outstanding: z.number(), thisMonth: z.number(),
    awaitingCount: z.number(), billCounts: z.object({ paid: z.number(), partial: z.number(), pending: z.number() }),
    byClass: z.array(z.object({ className: z.string(), billed: z.number(), collected: z.number(), outstanding: z.number() })),
    recent: z.array(paymentSchema),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const today = todayIST();
    const [bills, pays, awaiting, st] = await Promise.all([
      fetchBills({ session: input.session }),
      fetchPayments({ session: input.session, status: 'Confirmed' }),
      fetchPayments({ session: input.session, status: 'Pending Verification' }),
      zite.sql({ query: `SELECT COUNT(*) AS c FROM "Students" WHERE COALESCE("status", 'Active') = 'Active'` }),
    ]);
    const r2 = (x: number) => Math.round(x * 100) / 100;
    const classMap = new Map<string, { billed: number; collected: number; outstanding: number }>();
    bills.forEach((b) => {
      const c = classMap.get(b.className || '—') ?? { billed: 0, collected: 0, outstanding: 0 };
      c.billed += b.totalDue; c.collected += b.paid; c.outstanding += b.remaining;
      classMap.set(b.className || '—', c);
    });
    return {
      students: Number(st.rows[0]?.c ?? 0),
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
      byClass: [...classMap.entries()].map(([className, v]) => ({ className, billed: r2(v.billed), collected: r2(v.collected), outstanding: r2(v.outstanding) }))
        .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true })),
      recent: pays.slice(0, 8),
    };
  },
});

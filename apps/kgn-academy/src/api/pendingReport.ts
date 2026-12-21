import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, fetchBills, fetchMonths, allocate } from '../server/fees';
import { monthAllocSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Lists genuine outstanding month-wise balances (excludes paid and cancelled bills)',
  inputSchema: z.object({ token: z.string().optional(),
    session: z.string().optional(), className: z.string().optional(), month: z.string().optional(), search: z.string().optional(),
  }),
  outputSchema: z.object({
    rows: z.array(monthAllocSchema),
    totals: z.object({ outstanding: z.number(), students: z.number(), unpaid: z.number(), partial: z.number() }),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const bills = (await fetchBills({ session: input.session, className: input.className, search: input.search }))
      .filter((b) => b.remaining > 0);
    let rows = allocate(bills, await fetchMonths(bills.map((b) => b.id))).filter((r) => r.remaining > 0);
    if (input.month) rows = rows.filter((r) => r.month === input.month);
    rows.sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.studentName.localeCompare(b.studentName) || a.monthOrder - b.monthOrder);
    return {
      rows,
      totals: {
        outstanding: Math.round(rows.reduce((a, r) => a + r.remaining, 0) * 100) / 100,
        students: new Set(rows.map((r) => r.studentId)).size,
        unpaid: rows.filter((r) => r.status === 'Pending').length,
        partial: rows.filter((r) => r.status === 'Partially Paid').length,
      },
    };
  },
});

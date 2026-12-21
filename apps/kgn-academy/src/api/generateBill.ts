import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, createBill, badRequest, todayIST } from '../server/fees';

export default createEndpoint({
  description: 'Generates one fee bill for a student covering one or more months (skips already billed months)',
  inputSchema: z.object({ token: z.string().optional(),
    studentId: z.string(), session: z.string(), months: z.array(z.string()), billDate: z.string().optional(), notes: z.string().optional(),
  }),
  outputSchema: z.object({ billId: z.string(), billNumber: z.string(), skipped: z.array(z.string()) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    if (!input.session.trim()) throw badRequest('Academic session is required.');
    if (input.months.length === 0) throw badRequest('Select at least one month.');
    return createBill(input.studentId, input.session.trim(), input.months, input.billDate || todayIST(), input.notes ?? '');
  },
});

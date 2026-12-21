import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, previewBill } from '../server/fees';
import { lineSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Calculates a bill breakdown for a student and selected months from database records',
  inputSchema: z.object({ token: z.string().optional(), studentId: z.string(), session: z.string(), months: z.array(z.string()) }),
  outputSchema: z.object({
    student: z.object({ id: z.string(), name: z.string(), admissionNumber: z.string(), className: z.string(), session: z.string(), fatherName: z.string() }),
    monthlyFee: z.number(), lines: z.array(lineSchema), monthsTotal: z.number(), previousBalance: z.number(),
    totalDue: z.number(), earlierOutstanding: z.number(), billedMonths: z.array(z.string()),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    return previewBill(input.studentId, input.session, input.months);
  },
});

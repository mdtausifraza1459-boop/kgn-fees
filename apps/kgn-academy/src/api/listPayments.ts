import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, fetchPayments } from '../server/fees';
import { paymentSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Lists payment transactions with filters',
  inputSchema: z.object({ token: z.string().optional(),
    session: z.string().optional(), className: z.string().optional(), method: z.string().optional(), status: z.string().optional(),
    from: z.string().optional(), to: z.string().optional(), search: z.string().optional(), paymentId: z.string().optional(),
  }),
  outputSchema: z.object({ payments: z.array(paymentSchema) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    return { payments: await fetchPayments(input) };
  },
});

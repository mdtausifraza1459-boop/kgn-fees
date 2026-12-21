import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, fetchBills } from '../server/fees';
import { billSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Lists fee bills with confirmed paid amounts and remaining balances',
  inputSchema: z.object({ token: z.string().optional(),
    session: z.string().optional(), className: z.string().optional(), month: z.string().optional(),
    search: z.string().optional(), status: z.string().optional(), studentId: z.string().optional(),
  }),
  outputSchema: z.object({ bills: z.array(billSchema) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const bills = await fetchBills({ ...input, includeCancelled: input.status === 'Cancelled' || input.status === 'All' });
    return { bills: input.status && input.status !== 'All' ? bills.filter((b) => b.status === input.status) : bills };
  },
});

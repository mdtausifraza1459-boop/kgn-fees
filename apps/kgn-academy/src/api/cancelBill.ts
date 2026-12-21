import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, fetchBills, fetchPayments, badRequest } from '../server/fees';

export default createEndpoint({
  description: 'Cancels a bill that has no confirmed or pending payments (record is kept, never deleted)',
  inputSchema: z.object({ token: z.string().optional(), billId: z.string(), reason: z.string() }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
    if (!bill) throw badRequest('Bill not found.');
    if (bill.status === 'Cancelled') throw badRequest('Bill is already cancelled.');
    const pays = await fetchPayments({ billId: bill.id });
    if (pays.some((p) => p.paymentStatus === 'Confirmed' || p.paymentStatus === 'Pending Verification')) {
      throw badRequest('This bill has payments recorded. Reject or cancel those payments first.');
    }
    await zite.feeBills.update({
      id: bill.id,
      record: { billStatus: 'Cancelled', notes: `${bill.notes ? `${bill.notes}\n` : ''}Cancelled by ${actor.email}: ${input.reason}` },
    });
    return { success: true };
  },
});

import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, fetchPayments, fetchBills, badRequest } from '../server/fees';

export default createEndpoint({
  description: 'Confirms, rejects or cancels a payment (admins only)',
  inputSchema: z.object({ token: z.string().optional(), paymentId: z.string(), action: z.enum(['Confirm', 'Reject', 'Cancel']), reason: z.string().optional() }),
  outputSchema: z.object({ paymentStatus: z.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [p] = await fetchPayments({ paymentId: input.paymentId });
    if (!p) throw badRequest('Payment not found.');
    if (input.action !== 'Cancel' && p.paymentStatus !== 'Pending Verification') throw badRequest('Only payments awaiting verification can be confirmed or rejected.');
    if (input.action === 'Cancel' && (p.paymentStatus === 'Cancelled' || p.paymentStatus === 'Rejected')) throw badRequest('Payment is already void.');
    if (input.action === 'Confirm') {
      const [bill] = await fetchBills({ billId: p.billId, includeCancelled: true });
      if (bill && bill.paid + p.amount > bill.totalDue + 0.001) throw badRequest('Confirming would exceed the bill total.');
    }
    const status = input.action === 'Confirm' ? 'Confirmed' : input.action === 'Reject' ? 'Rejected' : 'Cancelled';
    const note = input.reason ? `${p.notes ? `${p.notes}\n` : ''}${status} by ${actor.email}: ${input.reason}` : p.notes;
    await zite.payments.update({
      id: p.id,
      record: { paymentStatus: status, verifiedBy: actor.id, verifiedAt: new Date().toISOString(), notes: note },
    });
    return { paymentStatus: status };
  },
});

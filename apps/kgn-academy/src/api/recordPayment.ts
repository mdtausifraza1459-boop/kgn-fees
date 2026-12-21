import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, fetchBills, badRequest, makeNumber, todayIST } from '../server/fees';

export default createEndpoint({
  description: 'Records a full or partial payment against a bill with a unique receipt number',
  inputSchema: z.object({ token: z.string().optional(),
    billId: z.string(), amount: z.number(), paymentDate: z.string().optional(),
    paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer']), transactionReference: z.string().optional(),
    notes: z.string().optional(), verified: z.boolean().optional(),
  }),
  outputSchema: z.object({ paymentId: z.string(), receiptNumber: z.string(), paymentStatus: z.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
    if (!bill) throw badRequest('Bill not found.');
    if (bill.status === 'Cancelled') throw badRequest('Cannot record payment on a cancelled bill.');
    const amount = Math.round(input.amount * 100) / 100;
    if (!(amount > 0)) throw badRequest('Amount must be greater than zero.');
    const open = Math.round((bill.totalDue - bill.paid - bill.pendingVerification) * 100) / 100;
    if (amount > open + 0.001) {
      throw badRequest(`Amount exceeds the remaining balance of ₹${open.toFixed(2)}${bill.pendingVerification ? ' (including payments awaiting verification)' : ''}.`);
    }
    const ref = (input.transactionReference ?? '').trim();
    if (input.paymentMethod !== 'Cash' && !ref) throw badRequest('Transaction reference is required for UPI and bank transfer.');
    // Cash counted by the admin is confirmed on entry. UPI/bank payments stay
    // "Pending Verification" unless the admin explicitly confirms they checked it.
    const confirmed = input.paymentMethod === 'Cash' || input.verified === true;
    const receiptNumber = makeNumber('KGN-R');
    const p = await zite.payments.create({
      record: {
        receiptNumber, bill: bill.id, student: bill.studentId, amount,
        paymentDate: input.paymentDate || todayIST(), paymentMethod: input.paymentMethod, transactionReference: ref,
        paymentStatus: confirmed ? 'Confirmed' : 'Pending Verification', notes: input.notes ?? '',
        verifiedBy: confirmed ? actor.id : null, verifiedAt: confirmed ? new Date().toISOString() : null,
      },
    });
    // Over-payment guard for simultaneous entries: re-read and roll back this one if it pushed past the total.
    const [after] = await fetchBills({ billId: bill.id, includeCancelled: true });
    if (after && after.paid + after.pendingVerification > after.totalDue + 0.001) {
      await zite.payments.update({ id: p.id, record: { paymentStatus: 'Cancelled', notes: 'Auto-cancelled: simultaneous entry exceeded bill total.' } });
      throw badRequest('Another payment was recorded at the same time and the bill would be over-paid. Please refresh.');
    }
    return { paymentId: p.id, receiptNumber, paymentStatus: confirmed ? 'Confirmed' : 'Pending Verification' };
  },
});

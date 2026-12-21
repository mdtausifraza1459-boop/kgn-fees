import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, badRequest, makeNumber, todayIST } from '../server/fees';

export default createEndpoint({
  description: 'Creates, edits or cancels an external fee bill (dress, books, etc.)',
  inputSchema: z.object({
    id: z.string().optional(),
    cancel: z.boolean().optional(),
    studentId: z.string().optional(),
    billDate: z.string().optional(),
    items: z.array(z.object({ name: z.string(), amount: z.number() })).optional(),
    amountPaid: z.number().optional(),
    paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer']).optional(),
    notes: z.string().optional(),
  }),
  outputSchema: z.object({ id: z.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user);
    const stamp = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} — ${actor.email}`;

    if (input.id && input.cancel) {
      const cur = await zite.externalFeeBills.findOne({ id: input.id });
      await zite.externalFeeBills.update({ id: input.id, record: { billStatus: 'Cancelled', editHistory: `${cur?.editHistory ? cur.editHistory + '\n' : ''}${stamp}: cancelled` } });
      return { id: input.id };
    }

    const items = (input.items ?? []).filter((i) => i.name.trim() && i.amount > 0).map((i) => ({ name: i.name.trim(), amount: Math.round(i.amount * 100) / 100 }));
    if (!input.studentId) throw badRequest('Please select a student.');
    if (items.length === 0) throw badRequest('Add at least one item with an amount.');
    const total = Math.round(items.reduce((s, i) => s + i.amount, 0) * 100) / 100;
    const paid = Math.max(0, input.amountPaid ?? 0);
    if (paid > total) throw badRequest('Amount paid cannot be more than the total.');
    const record = {
      student: input.studentId, billDate: input.billDate || todayIST(), items: JSON.stringify(items),
      totalAmount: total, amountPaid: paid, paymentMethod: input.paymentMethod ?? 'Cash', notes: input.notes ?? '',
    };

    if (input.id) {
      const cur = await zite.externalFeeBills.findOne({ id: input.id });
      if (!cur) throw badRequest('Bill not found.');
      if (cur.billStatus === 'Cancelled') throw badRequest('A cancelled bill cannot be edited.');
      const change = `${stamp}: edited (total ${cur.totalAmount ?? 0} → ${total}, paid ${cur.amountPaid ?? 0} → ${paid})`;
      await zite.externalFeeBills.update({ id: input.id, record: { ...record, editHistory: `${cur.editHistory ? cur.editHistory + '\n' : ''}${change}` } });
      return { id: input.id };
    }
    const created = await zite.externalFeeBills.create({
      record: { ...record, billNumber: makeNumber('KGN-X'), billStatus: 'Active', editHistory: `${stamp}: created (total ${total}, paid ${paid})` },
    });
    return { id: created.id };
  },
});

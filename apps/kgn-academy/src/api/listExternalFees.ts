import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin } from '../server/fees';

const item = z.object({ name: z.string(), amount: z.number() });

export default createEndpoint({
  description: 'Lists external fee bills (dress, books, etc.) with student details',
  inputSchema: z.object({ id: z.string().optional(), studentId: z.string().optional(), search: z.string().optional() }),
  outputSchema: z.object({
    bills: z.array(z.object({
      id: z.string(), billNumber: z.string(), billDate: z.string(), studentId: z.string(),
      studentName: z.string(), admissionNumber: z.string(), className: z.string(), fatherName: z.string(),
      items: z.array(item), totalAmount: z.number(), amountPaid: z.number(), balance: z.number(),
      paymentMethod: z.string(), status: z.string(), notes: z.string(), editHistory: z.string(),
    })),
  }),
  execute: async ({ input, context }) => {
    await requireAdmin(context.user);
    const [{ records }, { records: students }] = await Promise.all([
      zite.externalFeeBills.findAll({ limit: 2000, sort: [{ field: 'billDate', direction: 'desc' }] }),
      zite.students.findAll({ limit: 2000 }),
    ]);
    const sMap = new Map(students.map((s) => [s.id, s]));
    const q = input.search?.trim().toLowerCase();
    const bills = records
      .filter((r) => !input.id || r.id === input.id)
      .map((r) => {
        const sid = Array.isArray(r.student) ? r.student[0] : r.student ?? '';
        const s = sMap.get(sid ?? '');
        let items: { name: string; amount: number }[] = [];
        try { items = JSON.parse(r.items || '[]'); } catch { items = []; }
        const total = r.totalAmount ?? 0, paid = r.amountPaid ?? 0;
        const cancelled = r.billStatus === 'Cancelled';
        return {
          id: r.id, billNumber: r.billNumber ?? '', billDate: r.billDate ?? '', studentId: sid ?? '',
          studentName: s?.studentName ?? '—', admissionNumber: s?.admissionNumber ?? '', className: s?.class ?? '',
          fatherName: s?.fatherName ?? '', items, totalAmount: total, amountPaid: paid,
          balance: cancelled ? 0 : Math.max(0, Math.round((total - paid) * 100) / 100),
          paymentMethod: r.paymentMethod ?? '',
          status: cancelled ? 'Cancelled' : paid >= total ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Pending',
          notes: r.notes ?? '', editHistory: r.editHistory ?? '',
        };
      })
      .filter((b) => !input.studentId || b.studentId === input.studentId)
      .filter((b) => !q || `${b.studentName} ${b.admissionNumber} ${b.billNumber} ${b.className}`.toLowerCase().includes(q))
      .sort((a, b) => b.billDate.localeCompare(a.billDate));
    return { bills };
  },
});

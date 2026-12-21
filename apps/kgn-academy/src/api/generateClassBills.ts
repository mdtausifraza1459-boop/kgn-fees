import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, createBill, badRequest, todayIST } from '../server/fees';

export default createEndpoint({
  description: 'Generates bills for every active student of a class for the selected months, skipping already billed months',
  inputSchema: z.object({ token: z.string().optional(), className: z.string(), session: z.string(), months: z.array(z.string()), billDate: z.string().optional() }),
  outputSchema: z.object({
    created: z.number(), skipped: z.number(),
    results: z.array(z.object({ studentName: z.string(), outcome: z.string() })),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    if (!input.className || !input.session || input.months.length === 0) throw badRequest('Class, session and months are required.');
    const { records } = await zite.students.findAll({ filters: { class: input.className }, limit: 2000 });
    const active = records.filter((s) => (s.status ?? 'Active') !== 'Inactive');
    const results: { studentName: string; outcome: string }[] = [];
    let created = 0;
    for (const st of active) {
      try {
        const r = await createBill(st.id, input.session, input.months, input.billDate || todayIST(), '');
        created++;
        results.push({ studentName: st.studentName ?? '', outcome: `Bill ${r.billNumber}${r.skipped.length ? ` (skipped ${r.skipped.join(', ')})` : ''}` });
      } catch (e) {
        const msg = (e as { userFacingMessage?: string }).userFacingMessage ?? (e as Error).message;
        results.push({ studentName: st.studentName ?? '', outcome: `Skipped: ${msg}` });
      }
    }
    return { created, skipped: active.length - created, results };
  },
});

import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin } from '../server/fees';

export default createEndpoint({
  description: 'Lists class-wise monthly fees and administrators',
  inputSchema: z.object({ token: z.string().optional(),}),
  outputSchema: z.object({
    classFees: z.array(z.object({ id: z.string(), className: z.string(), session: z.string(), monthlyFee: z.number() })),
    admins: z.array(z.object({ id: z.string(), email: z.string() })),
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [fees, admins] = await Promise.all([zite.classFees.findAll({ limit: 2000 }), zite.admins.findAll({ limit: 500 })]);
    return {
      classFees: fees.records
        .map((f) => ({ id: f.id, className: f.class ?? '', session: f.academicSession ?? '', monthlyFee: Number(f.monthlyFee ?? 0) }))
        .sort((a, b) => b.session.localeCompare(a.session) || a.className.localeCompare(b.className, undefined, { numeric: true })),
      admins: admins.records.map((a) => ({ id: a.id, email: a.email ?? '' })),
    };
  },
});

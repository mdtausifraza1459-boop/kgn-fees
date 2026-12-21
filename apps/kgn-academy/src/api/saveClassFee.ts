import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, badRequest } from '../server/fees';

export default createEndpoint({
  description: 'Creates, updates or removes a class-wise monthly fee',
  inputSchema: z.object({ token: z.string().optional(),
    id: z.string().optional(), className: z.string(), session: z.string(), monthlyFee: z.number(), remove: z.boolean().optional(),
  }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    if (input.remove && input.id) {
      await zite.classFees.delete({ id: input.id });
      return { success: true };
    }
    if (!input.className.trim() || !input.session.trim() || input.monthlyFee <= 0) throw badRequest('Class, session and a positive fee are required.');
    await zite.classFees.bulkCreate({
      records: [{ class: input.className.trim(), academicSession: input.session.trim(), monthlyFee: input.monthlyFee }],
      matchOn: ['class', 'academicSession'],
    });
    return { success: true };
  },
});

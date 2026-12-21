import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, badRequest } from '../server/fees';

export default createEndpoint({
  description: 'Deletes a student only if they have no fee bills or payments',
  inputSchema: z.object({ token: z.string().optional(), id: z.string() }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const res = await zite.sql({
      query: `SELECT (SELECT COUNT(*) FROM "FeeBillsStudents" WHERE "studentsId"::text = $1) + (SELECT COUNT(*) FROM "PaymentsStudents" WHERE "studentsId"::text = $1) AS c`,
      params: [input.id],
    });
    if (Number(res.rows[0]?.c ?? 0) > 0) throw badRequest('This student has fee history and cannot be deleted. Mark them Inactive instead.');
    await zite.students.delete({ id: input.id });
    return { success: true };
  },
});

import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, sessions, classes, currentSession, MONTHS } from '../server/fees';

export default createEndpoint({
  description: 'Lists academic sessions, classes and months for filters',
  inputSchema: z.object({ token: z.string().optional(),}),
  outputSchema: z.object({ sessions: z.array(z.string()), classes: z.array(z.string()), currentSession: z.string(), months: z.array(z.string()) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const cur = currentSession();
    const ss = await sessions();
    return { sessions: ss.includes(cur) ? ss : [cur, ...ss], classes: await classes(), currentSession: cur, months: MONTHS };
  },
});

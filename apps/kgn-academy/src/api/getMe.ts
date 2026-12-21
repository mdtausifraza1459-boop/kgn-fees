import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin } from '../server/fees';

export default createEndpoint({
  description: 'Checks whether the signed-in user is an authorised administrator',
  authenticated: true,
  inputSchema: z.object({}),
  outputSchema: z.object({ isAdmin: z.boolean(), email: z.string() }),
  execute: async ({ context }) => {
    try {
      await requireAdmin(context.user);
      return { isAdmin: true, email: context.user.email };
    } catch {
      return { isAdmin: false, email: context.user.email };
    }
  },
});

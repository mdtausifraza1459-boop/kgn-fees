import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { requireAdmin, badRequest } from '../server/fees';

export default createEndpoint({
  description: 'Creates or updates a student admission record',
  inputSchema: z.object({ token: z.string().optional(),
    id: z.string().optional(),
    studentName: z.string(), admissionNumber: z.string(), className: z.string(), academicSession: z.string(),
    fatherName: z.string(), motherName: z.string(), phone: z.string(), address: z.string(),
    dateOfBirth: z.string(), admissionDate: z.string(), monthlyFee: z.number(), openingBalance: z.number(), status: z.string(),
  }),
  outputSchema: z.object({ id: z.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const adm = input.admissionNumber.trim();
    if (!input.studentName.trim()) throw badRequest('Student name is required.');
    if (input.monthlyFee < 0 || input.openingBalance < 0) throw badRequest('Amounts cannot be negative.');
    const dup = !adm ? { rows: [] as Record<string, unknown>[] } : await zite.sql({
      query: `SELECT id::text AS id FROM "Students" WHERE LOWER("admissionNumber") = LOWER($1) LIMIT 5`, params: [adm],
    });
    if (dup.rows.some((r) => String(r.id) !== input.id)) throw badRequest(`Admission number ${adm} already belongs to another student.`);
    const record = {
      studentName: input.studentName.trim(), admissionNumber: adm, class: input.className.trim(), academicSession: input.academicSession.trim(),
      fatherName: input.fatherName, motherName: input.motherName, phone: input.phone || null, address: input.address,
      dateOfBirth: input.dateOfBirth || null, admissionDate: input.admissionDate || null,
      monthlyFee: input.monthlyFee, openingBalance: input.openingBalance, status: input.status || 'Active',
    };
    if (input.id) {
      await zite.students.update({ id: input.id, record });
      return { id: input.id };
    }
    const created = await zite.students.create({ record });
    return { id: created.id };
  },
});

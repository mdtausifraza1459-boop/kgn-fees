import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { requireAdmin, sqlAll } from '../server/fees';
import { studentSchema } from '../server/schemas';

export default createEndpoint({
  description: 'Searches student admission records',
  inputSchema: z.object({ token: z.string().optional(),
    search: z.string().optional(), className: z.string().optional(), session: z.string().optional(), status: z.string().optional(),
  }),
  outputSchema: z.object({ students: z.array(studentSchema) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.split('?').join(`$${params.length}`)); };
    if (input.search) add(`("studentName" ILIKE ? OR "admissionNumber" ILIKE ? OR "fatherName" ILIKE ?)`, `%${input.search}%`);
    if (input.className) add(`"class" = ?`, input.className);
    if (input.session) add(`"academicSession" = ?`, input.session);
    if (input.status) add(`COALESCE("status", 'Active') = ?`, input.status);
    const rows = await sqlAll(`
      SELECT id::text AS "id", "studentName" AS "studentName", "admissionNumber" AS "admissionNumber", "class" AS "className",
        "academicSession" AS "academicSession", "fatherName" AS "fatherName", "motherName" AS "motherName", "phone" AS "phone",
        "address" AS "address", to_char("dateOfBirth", 'YYYY-MM-DD') AS "dateOfBirth", to_char("admissionDate", 'YYYY-MM-DD') AS "admissionDate",
        COALESCE("monthlyFee", 0) AS "monthlyFee", COALESCE("openingBalance", 0) AS "openingBalance", COALESCE("status", 'Active') AS "status"
      FROM "Students" ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY "studentName"`, params);
    const str = (v: unknown) => (v == null ? '' : String(v));
    return {
      students: rows.map((r) => ({
        id: str(r.id), studentName: str(r.studentName), admissionNumber: str(r.admissionNumber), className: str(r.className),
        academicSession: str(r.academicSession), fatherName: str(r.fatherName), motherName: str(r.motherName), phone: str(r.phone),
        address: str(r.address), dateOfBirth: str(r.dateOfBirth), admissionDate: str(r.admissionDate),
        monthlyFee: Number(r.monthlyFee), openingBalance: Number(r.openingBalance), status: str(r.status),
      })),
    };
  },
});

import { z } from 'zod';

export const billSchema = z.object({
  id: z.string(), billNumber: z.string(), session: z.string(), billDate: z.string(), monthsLabel: z.string(),
  monthsTotal: z.number(), previousBalance: z.number(), totalDue: z.number(), billStatus: z.string(),
  createdAt: z.string(), notes: z.string(),
  studentId: z.string(), studentName: z.string(), admissionNumber: z.string(), className: z.string(),
  paid: z.number(), pendingVerification: z.number(), remaining: z.number(), status: z.string(),
});

export const monthAllocSchema = z.object({
  billId: z.string(), billNumber: z.string(), month: z.string(), monthOrder: z.number(), session: z.string(),
  studentId: z.string(), studentName: z.string(), admissionNumber: z.string(), className: z.string(),
  feeDue: z.number(), previousBalance: z.number(), totalDue: z.number(), paid: z.number(), remaining: z.number(),
  status: z.string(),
});

export const paymentSchema = z.object({
  id: z.string(), receiptNumber: z.string(), amount: z.number(), paymentDate: z.string(), paymentMethod: z.string(),
  transactionReference: z.string(), paymentStatus: z.string(), notes: z.string(), verifiedAt: z.string(), recordedAt: z.string(),
  billId: z.string(), billNumber: z.string(), monthsLabel: z.string(), session: z.string(),
  studentId: z.string(), studentName: z.string(), admissionNumber: z.string(), className: z.string(),
});

export const studentSchema = z.object({
  id: z.string(), studentName: z.string(), admissionNumber: z.string(), className: z.string(), academicSession: z.string(),
  fatherName: z.string(), motherName: z.string(), phone: z.string(), address: z.string(), dateOfBirth: z.string(),
  admissionDate: z.string(), monthlyFee: z.number(), openingBalance: z.number(), status: z.string(),
  photoUrl: z.string().optional(),
});

export const lineSchema = z.object({ month: z.string(), fee: z.number(), alreadyBilled: z.boolean(), billNumber: z.string() });

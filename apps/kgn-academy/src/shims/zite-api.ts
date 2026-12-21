import type { z } from 'zod';
import { getCurrentUser } from './zite-auth';
import { ZiteError, type EndpointDefinition } from './zite-backend';

import cancelBillEp from '../api/cancelBill';
import collectionReportEp from '../api/collectionReport';
import deleteStudentEp from '../api/deleteStudent';
import feeDashboardEp from '../api/feeDashboard';
import generateBillEp from '../api/generateBill';
import generateClassBillsEp from '../api/generateClassBills';
import getBillEp from '../api/getBill';
import getFeeSettingsEp from '../api/getFeeSettings';
import getLedgerEp from '../api/getLedger';
import getMeEp from '../api/getMe';
import getOptionsEp from '../api/getOptions';
import listBillsEp from '../api/listBills';
import listExternalFeesEp from '../api/listExternalFees';
import listPaymentsEp from '../api/listPayments';
import listStudentsEp from '../api/listStudents';
import manageAdminEp from '../api/manageAdmin';
import pendingReportEp from '../api/pendingReport';
import previewBillEp from '../api/previewBill';
import recordPaymentEp from '../api/recordPayment';
import saveClassFeeEp from '../api/saveClassFee';
import saveExternalFeeEp from '../api/saveExternalFee';
import saveStudentEp from '../api/saveStudent';
import verifyPaymentEp from '../api/verifyPayment';

function wrap<TInput extends z.ZodTypeAny, TOutput extends z.ZodTypeAny>(
  ep: EndpointDefinition<TInput, TOutput>
) {
  return async (input: z.infer<TInput>): Promise<z.infer<TOutput>> => {
    const user = getCurrentUser();
    if (!user) {
      throw new ZiteError({
        code: 'UNAUTHORIZED',
        message: 'Login required',
        userFacingMessage: 'Please sign in.',
      });
    }
    const parsedInput = ep.inputSchema.parse(input ?? {});
    const result = await ep.execute({ input: parsedInput, context: { user } });
    return result;
  };
}

export const cancelBill = wrap(cancelBillEp);
export const collectionReport = wrap(collectionReportEp);
export const deleteStudent = wrap(deleteStudentEp);
export const feeDashboard = wrap(feeDashboardEp);
export const generateBill = wrap(generateBillEp);
export const generateClassBills = wrap(generateClassBillsEp);
export const getBill = wrap(getBillEp);
export const getFeeSettings = wrap(getFeeSettingsEp);
export const getLedger = wrap(getLedgerEp);
export const getMe = wrap(getMeEp);
export const getOptions = wrap(getOptionsEp);
export const listBills = wrap(listBillsEp);
export const listExternalFees = wrap(listExternalFeesEp);
export const listPayments = wrap(listPaymentsEp);
export const listStudents = wrap(listStudentsEp);
export const manageAdmin = wrap(manageAdminEp);
export const pendingReport = wrap(pendingReportEp);
export const previewBill = wrap(previewBillEp);
export const recordPayment = wrap(recordPaymentEp);
export const saveClassFee = wrap(saveClassFeeEp);
export const saveExternalFee = wrap(saveExternalFeeEp);
export const saveStudent = wrap(saveStudentEp);
export const verifyPayment = wrap(verifyPaymentEp);

export type CancelBillOutputType = z.infer<typeof cancelBillEp.outputSchema>;
export type CollectionReportOutputType = z.infer<typeof collectionReportEp.outputSchema>;
export type DeleteStudentOutputType = z.infer<typeof deleteStudentEp.outputSchema>;
export type FeeDashboardOutputType = z.infer<typeof feeDashboardEp.outputSchema>;
export type GenerateBillOutputType = z.infer<typeof generateBillEp.outputSchema>;
export type GenerateClassBillsOutputType = z.infer<typeof generateClassBillsEp.outputSchema>;
export type GetBillOutputType = z.infer<typeof getBillEp.outputSchema>;
export type GetFeeSettingsOutputType = z.infer<typeof getFeeSettingsEp.outputSchema>;
export type GetLedgerOutputType = z.infer<typeof getLedgerEp.outputSchema>;
export type GetMeOutputType = z.infer<typeof getMeEp.outputSchema>;
export type GetOptionsOutputType = z.infer<typeof getOptionsEp.outputSchema>;
export type ListBillsOutputType = z.infer<typeof listBillsEp.outputSchema>;
export type ListExternalFeesOutputType = z.infer<typeof listExternalFeesEp.outputSchema>;
export type ListPaymentsOutputType = z.infer<typeof listPaymentsEp.outputSchema>;
export type ListStudentsOutputType = z.infer<typeof listStudentsEp.outputSchema>;
export type ManageAdminOutputType = z.infer<typeof manageAdminEp.outputSchema>;
export type PendingReportOutputType = z.infer<typeof pendingReportEp.outputSchema>;
export type PreviewBillOutputType = z.infer<typeof previewBillEp.outputSchema>;
export type RecordPaymentOutputType = z.infer<typeof recordPaymentEp.outputSchema>;
export type SaveClassFeeOutputType = z.infer<typeof saveClassFeeEp.outputSchema>;
export type SaveExternalFeeOutputType = z.infer<typeof saveExternalFeeEp.outputSchema>;
export type SaveStudentOutputType = z.infer<typeof saveStudentEp.outputSchema>;
export type VerifyPaymentOutputType = z.infer<typeof verifyPaymentEp.outputSchema>;

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBills, ListBillsOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { toast } from 'sonner';
import { PageHeader, inr, StatusBadge, errMsg, Empty } from '../lib/ui';
import StudentPicker, { StudentT } from '../components/StudentPicker';
import PaymentForm from '../components/PaymentForm';
import { cn } from '@project/components/lib/utils';

type Bill = ListBillsOutputType['bills'][0];

export default function RecordPayments() {
  const nav = useNavigate();
  const [student, setStudent] = useState<StudentT | null>(null);
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);
  useEffect(() => {
    if (!student) return;
    setBills(null); setBill(null);
    listBills({ studentId: student.id }).then((r) => setBills(r.bills.filter((b) => b.remaining > 0))).catch((e) => toast.error(errMsg(e)));
  }, [student]);

  return (
    <div>
      <PageHeader title="Record Payments" sub="Cash, UPI or bank transfer — full or partial payments against a bill" />
      {!student ? <StudentPicker onPick={setStudent} /> : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border bg-card p-3 sm:p-4">
              <div className="min-w-0 flex-1"><div className="truncate text-base font-bold sm:text-lg">{student.studentName}</div><div className="text-xs text-muted-foreground sm:text-sm">Adm. {student.admissionNumber} · Class {student.className}</div></div>
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => setStudent(null)}>Change</Button>
            </div>
            <div className="mb-2 font-semibold">Bills with balance</div>
            {!bills ? <Skeleton className="h-40" /> : bills.length === 0 ? <Empty text="No outstanding bills. Generate a bill first." /> : (
              <div className="space-y-2">
                {bills.map((b) => (
                  <button key={b.id} type="button" onClick={() => setBill(b)} className={cn('w-full rounded-xl border bg-card p-3 text-left', bill?.id === b.id && 'border-primary ring-2 ring-primary/30')}>
                    <div className="flex flex-wrap items-center justify-between gap-2"><b>{b.billNumber}</b><StatusBadge status={b.status} /></div>
                    <div className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{b.session} · {b.monthsLabel}</div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm"><span>Due {inr(b.totalDue)}</span><span className="text-accent">Paid {inr(b.paid)}</span><b>Balance {inr(b.remaining)}</b></div>
                    {b.pendingVerification > 0 && <div className="text-xs text-amber-700">{inr(b.pendingVerification)} awaiting verification</div>}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="lg:col-span-2">
            <div className="rounded-xl border bg-card p-4">
              {!bill ? <div className="text-sm text-muted-foreground">Select a bill to record a payment.</div> : (
                <>
                  <div className="mb-3 font-semibold text-primary">Payment for {bill.billNumber}</div>
                  <PaymentForm key={bill.id} billId={bill.id} maxAmount={Math.max(0, Math.round((bill.totalDue - bill.paid - bill.pendingVerification) * 100) / 100)} onDone={(id) => nav(`/receipts/${id}`)} />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

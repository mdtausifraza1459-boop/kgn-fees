import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getBill, listPayments, GetBillOutputType, ListPaymentsOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Letterhead, inr, fmtDate, StatusBadge, errMsg } from '../lib/ui';

export default function ReceiptView() {
  const { paymentId } = useParams();
  const nav = useNavigate();
  const [p, setP] = useState<ListPaymentsOutputType['payments'][0] | null>(null);
  const [bill, setBill] = useState<GetBillOutputType | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setError('');
    setP(null);
    setBill(null);
    listPayments({ paymentId }).then(async (r) => {
      const pay = r.payments[0];
      if (!pay) { setError('Receipt not found'); toast.error('Receipt not found'); return; }
      setP(pay);
      setBill(await getBill({ billId: pay.billId }));
    }).catch((e) => {
      const msg = errMsg(e);
      setError(msg);
      toast.error(msg);
    });
  }, [paymentId]);
  if (error) {
    return (
      <div className="space-y-4">
        <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-destructive">{error}</div>
      </div>
    );
  }
  if (!p || !bill) return <Skeleton className="h-[500px]" />;
  const b = bill.bill;
  const title = p.paymentStatus === 'Confirmed' ? 'Payment Receipt' : `Payment ${p.paymentStatus}`;

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
        <Button variant="outline" asChild><Link to={`/bills/${b.id}`}>View bill</Link></Button>
        <Button onClick={() => window.print()}>Print / Save PDF</Button>
      </div>
      {p.paymentStatus !== 'Confirmed' && (
        <div className="no-print mx-auto mb-3 max-w-[210mm] rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This payment is <b>{p.paymentStatus}</b>. It is not counted as received until confirmed.</div>
      )}
      <div className="a5-doc print-area relative mx-auto max-w-[210mm] overflow-hidden rounded-xl border bg-white p-4 shadow-sm sm:p-8">
        <Letterhead title={title} />
        <div className="doc-meta-grid mb-4 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><span className="text-muted-foreground">Receipt No:</span> <b>{p.receiptNumber}</b></div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Payment Date:</span> {fmtDate(p.paymentDate)}</div>
          <div><span className="text-muted-foreground">Student:</span> <b>{p.studentName}</b></div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Admission No:</span> {p.admissionNumber}</div>
          <div><span className="text-muted-foreground">Class:</span> {p.className}</div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Session:</span> {p.session}</div>
          <div><span className="text-muted-foreground">Against Bill:</span> {b.billNumber} ({fmtDate(b.billDate)})</div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Fee Months:</span> {b.monthsLabel}</div>
        </div>
        <div className="mb-4 rounded-lg border-2 border-accent bg-accent/5 p-3 sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><div className="text-xs uppercase text-muted-foreground">Amount received</div><div className="text-2xl font-extrabold tabular-nums text-accent sm:text-3xl">{inr(p.amount)}</div></div>
            <div className="text-sm sm:text-right"><div>Method: <b>{p.paymentMethod}</b></div>{p.transactionReference && <div>Ref: <b className="break-all">{p.transactionReference}</b></div>}<div className="mt-1"><StatusBadge status={p.paymentStatus} /></div></div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[360px] border text-sm">
            <thead className="bg-primary text-primary-foreground"><tr><th className="p-2 text-left">Month</th><th className="p-2 text-right">Monthly Fee</th><th className="p-2 text-right">Previous Balance</th><th className="p-2 text-right">Amount</th></tr></thead>
            <tbody>{bill.months.map((m) => (
              <tr key={m.month} className="border-b"><td className="p-2">{m.month}</td><td className="p-2 text-right tabular-nums">{inr(m.feeDue)}</td><td className="p-2 text-right tabular-nums">{m.previousBalance ? inr(m.previousBalance) : '—'}</td><td className="p-2 text-right tabular-nums">{inr(m.totalDue)}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <div className="ml-auto mt-3 w-full max-w-xs text-sm">
          <div className="flex justify-between border-b py-1"><span>Total amount due</span><span className="tabular-nums">{inr(b.totalDue)}</span></div>
          <div className="flex justify-between border-b py-1"><span>Total paid to date (confirmed)</span><span className="tabular-nums">{inr(b.paid)}</span></div>
          <div className="flex justify-between border-t-2 border-primary py-1 font-bold"><span>Remaining balance</span><span className="tabular-nums">{inr(b.remaining)}</span></div>
          <div className="mt-1 flex justify-between"><span>Bill status</span><StatusBadge status={b.status} /></div>
        </div>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-4 text-xs text-muted-foreground sm:mt-14">
          <span>Computer-generated receipt for a recorded payment.</span><span className="border-t border-foreground px-6 pt-1">Received by</span>
        </div>
      </div>
    </div>
  );
}

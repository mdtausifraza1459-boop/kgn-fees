import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getBill, cancelBill, GetBillOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Input } from '@project/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@project/components/ui/alert-dialog';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Letterhead, inr, fmtDate, StatusBadge, errMsg } from '../lib/ui';
import PaymentForm from '../components/PaymentForm';

const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className={`flex justify-between py-1 ${bold ? 'border-t-2 border-primary font-bold' : 'border-b'}`}><span>{k}</span><span className="tabular-nums">{v}</span></div>
);

export default function BillView() {
  const { billId } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState<GetBillOutputType | null>(null);
  const [error, setError] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const load = useCallback(() => {
    setError('');
    getBill({ billId: billId! })
      .then(setD)
      .catch((e) => {
        const msg = errMsg(e);
        setError(msg);
        toast.error(msg);
      });
  }, [billId]);
  useEffect(load, [load]);
  if (error) {
    return (
      <div className="space-y-4">
        <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-destructive">{error}</div>
      </div>
    );
  }
  if (!d) return <Skeleton className="h-[600px]" />;
  const b = d.bill;
  const payable = Math.max(0, Math.round((b.totalDue - b.paid - b.pendingVerification) * 100) / 100);

  const doCancel = async () => {
    try { await cancelBill({ billId: b.id, reason: reason || 'No reason given' }); setReason(''); toast.success('Bill cancelled'); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
        <Button variant="outline" asChild><Link to={`/ledger/${b.studentId}`}>Student ledger</Link></Button>
        <Button variant="outline" onClick={() => window.print()}>Print / Save PDF</Button>
        {b.status !== 'Cancelled' && payable > 0 && <Button className="bg-accent hover:bg-accent/90" onClick={() => setPayOpen(true)}>Record payment</Button>}
        {b.status !== 'Cancelled' && b.paid === 0 && b.pendingVerification === 0 && <Button variant="outline" className="text-destructive" onClick={() => setCancelOpen(true)}>Cancel bill</Button>}
      </div>
      <div className="a5-doc print-area mx-auto max-w-[210mm] rounded-xl border bg-white p-4 shadow-sm sm:p-8">
        <Letterhead title="Fee Bill" />
        <div className="doc-meta-grid mb-4 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><span className="text-muted-foreground">Bill No:</span> <b>{b.billNumber}</b></div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Bill Date:</span> {fmtDate(b.billDate)}</div>
          <div><span className="text-muted-foreground">Student:</span> <b>{b.studentName}</b></div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Admission No:</span> {b.admissionNumber}</div>
          <div><span className="text-muted-foreground">Father:</span> {d.student.fatherName || '—'}</div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Class:</span> {b.className} · <span className="text-muted-foreground">Session:</span> {b.session}</div>
        </div>
        <div className="mb-4 overflow-x-auto">
          <table className="w-full min-w-[360px] border text-sm">
            <thead className="bg-primary text-primary-foreground"><tr><th className="p-2 text-left">Fee Month</th><th className="p-2 text-right">Monthly Fee</th><th className="p-2 text-right">Previous Balance</th><th className="p-2 text-right">Amount</th></tr></thead>
            <tbody>
              {d.months.map((m) => (
                <tr key={m.month} className="border-b"><td className="p-2">{m.month}</td><td className="p-2 text-right tabular-nums">{inr(m.feeDue)}</td><td className="p-2 text-right tabular-nums">{m.previousBalance ? inr(m.previousBalance) : '—'}</td><td className="p-2 text-right tabular-nums">{inr(m.totalDue)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ml-auto w-full max-w-xs text-sm">
          <Row k="Months total" v={inr(b.monthsTotal)} />
          <Row k="Previous outstanding balance" v={inr(b.previousBalance)} />
          <Row k="Total amount due" v={inr(b.totalDue)} bold />
          <Row k="Amount paid (confirmed)" v={inr(b.paid)} />
          <Row k="Remaining balance" v={inr(b.remaining)} bold />
          <div className="mt-2 flex justify-between"><span>Payment status</span><StatusBadge status={b.status} /></div>
          {b.pendingVerification > 0 && <div className="mt-1 text-xs text-amber-700">{inr(b.pendingVerification)} awaiting verification</div>}
        </div>
        <h3 className="mb-2 mt-6 text-sm font-bold text-primary">Payment history</h3>
        {d.payments.length === 0 ? <div className="text-sm text-muted-foreground">No payments recorded.</div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border text-xs">
              <thead className="bg-secondary"><tr><th className="p-1.5 text-left">Date</th><th className="p-1.5 text-left">Receipt</th><th className="p-1.5 text-left">Method</th><th className="p-1.5 text-left">Reference</th><th className="p-1.5 text-right">Amount</th><th className="p-1.5 text-left">Status</th></tr></thead>
              <tbody>{d.payments.map((p) => (
                <tr key={p.id} className="border-b"><td className="whitespace-nowrap p-1.5">{fmtDate(p.paymentDate)}</td><td className="whitespace-nowrap p-1.5"><Link className="text-primary hover:underline" to={`/receipts/${p.id}`}>{p.receiptNumber}</Link></td><td className="p-1.5">{p.paymentMethod}</td><td className="p-1.5">{p.transactionReference || '—'}</td><td className="whitespace-nowrap p-1.5 text-right tabular-nums">{inr(p.amount)}</td><td className="p-1.5">{p.paymentStatus}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {b.notes && <p className="mt-4 whitespace-pre-wrap text-xs text-muted-foreground">Note: {b.notes}</p>}
        <div className="mt-10 flex flex-wrap items-end justify-between gap-4 text-xs text-muted-foreground sm:mt-12">
          <span>This is a computer-generated bill.</span><span className="border-t border-foreground px-6 pt-1">Authorised Signatory</span>
        </div>
      </div>
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent><DialogHeader><DialogTitle>Record payment — {b.billNumber}</DialogTitle></DialogHeader>
          <PaymentForm billId={b.id} maxAmount={payable} onDone={(id) => { setPayOpen(false); nav(`/receipts/${id}`); }} />
        </DialogContent>
      </Dialog>
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Cancel this bill?</AlertDialogTitle>
            <AlertDialogDescription>The bill is kept for records but marked Cancelled, and its months can be billed again.</AlertDialogDescription></AlertDialogHeader>
          <Input placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <AlertDialogFooter><AlertDialogCancel>Keep</AlertDialogCancel><AlertDialogAction onClick={doCancel}>Cancel bill</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

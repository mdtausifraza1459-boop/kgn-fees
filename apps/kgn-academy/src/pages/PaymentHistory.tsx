import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDebounce } from 'use-debounce';
import { listPayments, verifyPayment, ListPaymentsOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Skeleton } from '@project/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@project/components/ui/alert-dialog';
import { toast } from 'sonner';
import { PageHeader, inr, fmtDate, StatusBadge, PrintButtons, Letterhead, errMsg, Empty } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';

type P = ListPaymentsOutputType['payments'][0];
type Action = 'Confirm' | 'Reject' | 'Cancel';

export default function PaymentHistory() {
  const { opts } = useOptions();
  const [sp] = useSearchParams();
  const [f, setF] = useState({ session: '', className: '', method: '', status: sp.get('status') ?? '', search: '' });
  const [ds] = useDebounce(f.search, 300);
  const [rows, setRows] = useState<P[] | null>(null);
  const [act, setAct] = useState<{ p: P; a: Action } | null>(null);
  const [reason, setReason] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setRows(null);
    listPayments({ session: f.session || undefined, className: f.className || undefined, method: f.method || undefined, status: f.status || undefined, search: ds || undefined })
      .then((r) => setRows(r.payments)).catch((e) => toast.error(errMsg(e)));
  }, [f.session, f.className, f.method, f.status, ds, tick]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const run = async () => {
    if (!act) return;
    try { const r = await verifyPayment({ paymentId: act.p.id, action: act.a, reason }); toast.success(`Payment ${r.paymentStatus}`); setTick((t) => t + 1); }
    catch (e) { toast.error(errMsg(e)); } finally { setAct(null); setReason(''); }
  };
  const csv = () => [['Date', 'Receipt', 'Student', 'Adm No', 'Class', 'Bill', 'Months', 'Method', 'Reference', 'Amount', 'Status'],
    ...(rows ?? []).map((p) => [p.paymentDate, p.receiptNumber, p.studentName, p.admissionNumber, p.className, p.billNumber, p.monthsLabel, p.paymentMethod, p.transactionReference, p.amount, p.paymentStatus])];

  return (
    <div className="print-area">
      <PageHeader title="Payment History" sub="All recorded transactions, including verification of UPI and bank payments" actions={<PrintButtons csv={csv} filename="payments.csv" />} />
      <div className="print-only"><Letterhead title="Payment History" /></div>
      <div className="no-print mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="col-span-2 space-y-1 md:col-span-1"><Label className="text-xs text-muted-foreground">Search</Label><Input className="h-9 bg-card" placeholder="Name / adm / receipt" value={f.search} onChange={(e) => set('search')(e.target.value)} /></div>
        <FilterSelect label="Session" value={f.session} onChange={set('session')} items={opts.sessions} />
        <FilterSelect label="Class" value={f.className} onChange={set('className')} items={opts.classes} />
        <FilterSelect label="Method" value={f.method} onChange={set('method')} items={['Cash', 'UPI', 'Bank Transfer']} />
        <FilterSelect label="Status" value={f.status} onChange={set('status')} items={['Confirmed', 'Pending Verification', 'Rejected', 'Cancelled']} />
      </div>
      {!rows ? <Skeleton className="h-64" /> : rows.length === 0 ? <Empty text="No payments found." /> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Receipt</TableHead><TableHead>Student</TableHead><TableHead>Bill / Months</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead><TableHead className="no-print">Actions</TableHead></TableRow></TableHeader>
            <TableBody>{rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="whitespace-nowrap">{fmtDate(p.paymentDate)}</TableCell>
                <TableCell><Link className="text-primary hover:underline" to={`/receipts/${p.id}`}>{p.receiptNumber}</Link></TableCell>
                <TableCell><Link className="hover:underline" to={`/ledger/${p.studentId}`}>{p.studentName}</Link><div className="text-xs text-muted-foreground">{p.admissionNumber} · {p.className}</div></TableCell>
                <TableCell className="text-xs">{p.billNumber}<br />{p.monthsLabel}</TableCell>
                <TableCell>{p.paymentMethod}</TableCell>
                <TableCell className="text-xs">{p.transactionReference || '—'}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{inr(p.amount)}</TableCell>
                <TableCell><StatusBadge status={p.paymentStatus} /></TableCell>
                <TableCell className="no-print whitespace-nowrap">
                  {p.paymentStatus === 'Pending Verification' && <>
                    <Button size="sm" className="mr-1 bg-accent hover:bg-accent/90" onClick={() => setAct({ p, a: 'Confirm' })}>Confirm</Button>
                    <Button size="sm" variant="outline" className="text-destructive" onClick={() => setAct({ p, a: 'Reject' })}>Reject</Button>
                  </>}
                  {p.paymentStatus === 'Confirmed' && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setAct({ p, a: 'Cancel' })}>Void</Button>}
                </TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
      <AlertDialog open={!!act} onOpenChange={(o) => !o && setAct(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{act?.a} payment {act?.p.receiptNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              {act?.a === 'Confirm' ? `Confirm that ${inr(act.p.amount)} was received. It will reduce the outstanding balance.` : 'The payment stays in history but will not count toward the balance.'}
            </AlertDialogDescription></AlertDialogHeader>
          <Input placeholder="Remark (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <AlertDialogFooter><AlertDialogCancel>Back</AlertDialogCancel><AlertDialogAction onClick={run}>{act?.a}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

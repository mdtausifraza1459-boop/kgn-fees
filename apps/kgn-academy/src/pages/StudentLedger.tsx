import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getLedger, GetLedgerOutputType, listExternalFees, ListExternalFeesOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader, Stat, inr, fmtDate, StatusBadge, PrintButtons, Letterhead, errMsg, Empty } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';
import StudentPicker from '../components/StudentPicker';

function Finder() {
  const { opts } = useOptions();
  const nav = useNavigate();
  const [cls, setCls] = useState('');
  const [session, setSession] = useState('');
  return (
    <div>
      <PageHeader title="Student Fee Ledger" sub="Search by name, admission number, class or session" />
      <div className="mb-3 grid max-w-md grid-cols-2 gap-3">
        <FilterSelect label="Class" value={cls} onChange={setCls} items={opts.classes} />
        <FilterSelect label="Session" value={session} onChange={setSession} items={opts.sessions} />
      </div>
      <StudentPicker className={cls} session={session} onPick={(s) => nav(`/ledger/${s.id}`)} />
    </div>
  );
}

export default function StudentLedger() {
  const { studentId } = useParams();
  const { opts } = useOptions();
  const [session, setSession] = useState('');
  const [month, setMonth] = useState('');
  const [status, setStatus] = useState('');
  const [d, setD] = useState<GetLedgerOutputType | null>(null);
  const [ext, setExt] = useState<ListExternalFeesOutputType['bills']>([]);
  useEffect(() => {
    if (!studentId) return;
    listExternalFees({ studentId }).then((r) => setExt(r.bills)).catch((e) => toast.error(errMsg(e)));
  }, [studentId]);
  useEffect(() => {
    if (!studentId) return;
    setD(null);
    getLedger({ studentId, session: session || undefined }).then(setD).catch((e) => toast.error(errMsg(e)));
  }, [studentId, session]);
  const rows = useMemo(() => (d?.months ?? []).filter((m) => (!month || m.month === month) && (!status || m.status === status)), [d, month, status]);

  if (!studentId) return <Finder />;
  if (!d) return <Skeleton className="h-96 w-full" />;
  const s = d.student;
  const csv = () => [['Session', 'Month', 'Bill', 'Fee Due', 'Previous Balance', 'Total Due', 'Paid', 'Remaining', 'Status'],
    ...rows.map((r) => [r.session, r.month, r.billNumber, r.feeDue, r.previousBalance, r.totalDue, r.paid, r.remaining, r.status])];

  return (
    <div className="print-area">
      <PageHeader title="Student Fee Ledger — Combined View" actions={<>
        <Button asChild variant="outline"><Link to="/ledger"><ArrowLeft className="mr-2 h-4 w-4" />Find student</Link></Button>
        <Button asChild><Link to="/generate">Generate bill</Link></Button>
        <PrintButtons csv={csv} filename={`ledger-${s.admissionNumber}.csv`} />
      </>} />
      <div className="print-only"><Letterhead title="Fee Statement" /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border bg-card p-3 text-sm sm:grid-cols-3 sm:p-4 lg:grid-cols-6">
        <div className="col-span-2"><div className="text-xs text-muted-foreground">Student</div><div className="break-words text-base font-bold sm:text-lg">{s.studentName}</div></div>
        <div><div className="text-xs text-muted-foreground">Admission No.</div><div className="font-semibold">{s.admissionNumber}</div></div>
        <div><div className="text-xs text-muted-foreground">Class</div><div className="font-semibold">{s.className}</div></div>
        <div><div className="text-xs text-muted-foreground">Session</div><div className="font-semibold">{session || s.academicSession}</div></div>
        <div><div className="text-xs text-muted-foreground">Monthly fee</div><div className="font-semibold">{inr(s.monthlyFee)}</div></div>
      </div>
      <CombinedSummary monthly={d.totals.outstanding} ext={ext} />
      <h2 className="mb-2 mt-2 flex flex-wrap items-center gap-2 text-base font-bold text-primary sm:text-lg"><span className="rounded bg-primary px-2 py-0.5 text-xs font-bold uppercase text-primary-foreground">Monthly Fee</span>Monthly School Fee</h2>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total fees due" value={inr(d.totals.totalDue)} />
        <Stat label="Total paid (confirmed)" value={inr(d.totals.totalPaid)} tone="green" />
        <Stat label="Outstanding balance" value={inr(d.totals.outstanding)} tone="red" />
        <Stat label="Previous balance billed" value={inr(d.totals.previousBalance)} />
      </div>
      {d.totals.pendingVerification > 0 && <div className="no-print mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{inr(d.totals.pendingVerification)} is awaiting verification and is not yet counted as paid.</div>}
      <div className="no-print mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <FilterSelect label="Session" value={session} onChange={setSession} items={opts.sessions} />
        <FilterSelect label="Month" value={month} onChange={setMonth} items={opts.months} />
        <FilterSelect label="Status" value={status} onChange={setStatus} items={['Paid', 'Partially Paid', 'Pending']} />
      </div>
      <h3 className="mb-2 font-semibold text-primary">Month-wise bills (Bill type: Monthly Fee)</h3>
      {rows.length === 0 ? <Empty text="No bills match these filters." /> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Month</TableHead><TableHead className="text-right">Fee Due</TableHead><TableHead className="text-right">Previous Balance</TableHead><TableHead className="text-right">Total Amount Due</TableHead><TableHead className="text-right">Amount Paid</TableHead><TableHead className="text-right">Remaining Balance</TableHead><TableHead>Status</TableHead><TableHead className="no-print">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.billId + r.month}>
                  <TableCell><div className="font-medium">{r.month}</div><div className="text-xs text-muted-foreground">{r.session} · {r.billNumber}</div></TableCell>
                  <TableCell className="text-right tabular-nums">{inr(r.feeDue)}</TableCell>
                  <TableCell className="text-right tabular-nums">{inr(r.previousBalance)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{inr(r.totalDue)}</TableCell>
                  <TableCell className="text-right tabular-nums text-accent">{inr(r.paid)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{inr(r.remaining)}</TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                  <TableCell className="no-print"><Button asChild size="sm" variant="outline"><Link to={`/bills/${r.billId}`}>Open bill</Link></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <h3 className="mb-2 mt-6 font-semibold text-primary">Monthly Fee payment history</h3>
      {d.payments.length === 0 ? <Empty text="No payments recorded." /> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Receipt No.</TableHead><TableHead>Bill / Months</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{fmtDate(p.paymentDate)}</TableCell>
                  <TableCell><Link className="text-primary underline-offset-2 hover:underline" to={`/receipts/${p.id}`}>{p.receiptNumber}</Link></TableCell>
                  <TableCell className="text-xs">{p.billNumber}<br />{p.monthsLabel}</TableCell>
                  <TableCell>{p.paymentMethod}</TableCell>
                  <TableCell className="text-xs">{p.transactionReference || '—'}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{inr(p.amount)}</TableCell>
                  <TableCell><StatusBadge status={p.paymentStatus} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <ExternalSection bills={ext} />
    </div>
  );
}

function CombinedSummary({ monthly, ext }: { monthly: number; ext: ListExternalFeesOutputType['bills'] }) {
  const extBal = ext.filter((b) => b.status !== 'Cancelled').reduce((t, b) => t + b.balance, 0);
  return (
    <div className="mb-6 rounded-xl border-2 border-primary/30 bg-card p-4">
      <div className="mb-2 text-xs font-bold uppercase tracking-widest text-primary">Combined outstanding balance</div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Monthly Fee balance" value={inr(monthly)} tone="red" />
        <Stat label="External Fee balance" value={inr(extBal)} tone="red" />
        <Stat label="Total outstanding" value={inr(Math.round((monthly + extBal) * 100) / 100)} tone="red" />
      </div>
    </div>
  );
}

function ExternalSection({ bills }: { bills: ListExternalFeesOutputType['bills'] }) {
  const active = bills.filter((b) => b.status !== 'Cancelled');
  const sum = (f: (b: (typeof bills)[0]) => number) => active.reduce((t, b) => t + f(b), 0);
  return (
    <div className="mt-8 break-before-page">
      <h2 className="mb-2 flex flex-wrap items-center gap-2 text-base font-bold text-primary sm:text-lg"><span className="rounded bg-accent px-2 py-0.5 text-xs font-bold uppercase text-accent-foreground">External Fee</span>Dress, Books, Stationery etc.</h2>
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <Stat label="Total billed" value={inr(sum((b) => b.totalAmount))} />
        <Stat label="Paid" value={inr(sum((b) => b.amountPaid))} tone="green" />
        <div className="col-span-2 sm:col-span-1"><Stat label="Balance" value={inr(sum((b) => b.balance))} tone="red" /></div>
      </div>
      {bills.length === 0 ? <Empty text="No external fee bills for this student." /> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Bill Type</TableHead><TableHead>Bill No / Date</TableHead><TableHead>Items</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="text-right">Paid</TableHead><TableHead className="text-right">Balance</TableHead><TableHead>Payment</TableHead><TableHead>Status</TableHead><TableHead className="no-print">Actions</TableHead></TableRow></TableHeader>
            <TableBody>{bills.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="text-xs font-semibold">External Fee</TableCell>
                <TableCell><div className="font-medium">{b.billNumber}</div><div className="text-xs text-muted-foreground">{fmtDate(b.billDate)}</div></TableCell>
                <TableCell className="text-xs">{b.items.map((i) => `${i.name} (${inr(i.amount)})`).join(', ')}</TableCell>
                <TableCell className="text-right tabular-nums">{inr(b.totalAmount)}</TableCell>
                <TableCell className="text-right tabular-nums text-accent">{inr(b.amountPaid)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{inr(b.balance)}</TableCell>
                <TableCell className="text-xs">{b.amountPaid > 0 ? b.paymentMethod : '—'}</TableCell>
                <TableCell><StatusBadge status={b.status} /></TableCell>
                <TableCell className="no-print"><Button asChild size="sm" variant="outline"><Link to={`/external-fees/${b.id}`}>Open bill</Link></Button></TableCell>
              </TableRow>))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { collectionReport, CollectionReportOutputType } from '../lib/api';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Skeleton } from '@project/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { toast } from 'sonner';
import { PageHeader, Stat, inr, fmtDate, PrintButtons, Letterhead, errMsg, Empty } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';

const thisMonth = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 7);

export default function CollectionReport() {
  const { opts } = useOptions();
  const [f, setF] = useState({ session: '', month: thisMonth(), from: '', to: '', className: '', method: '' });
  const [d, setD] = useState<CollectionReportOutputType | null>(null);
  useEffect(() => {
    setD(null);
    const o = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
    collectionReport(o).then(setD).catch((e) => toast.error(errMsg(e)));
  }, [f]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const csv = () => [['Payment Date', 'Receipt', 'Student', 'Adm No', 'Class', 'Months', 'Amount', 'Method', 'Reference'],
    ...(d?.payments ?? []).map((p) => [p.paymentDate, p.receiptNumber, p.studentName, p.admissionNumber, p.className, p.monthsLabel, p.amount, p.paymentMethod, p.transactionReference])];
  const period = f.from || f.to ? `${fmtDate(f.from)} – ${fmtDate(f.to)}` : f.month || 'All dates';

  return (
    <div className="print-area">
      <PageHeader title="Monthly Collection Report" sub="Only confirmed payments are counted — each transaction once" actions={<PrintButtons csv={csv} filename={`collection-${f.month || 'range'}.csv`} />} />
      <div className="print-only"><Letterhead title="Collection Report" /><p className="mb-3 text-sm">Period: {period} · Session: {f.session || 'All'} · Class: {f.className || 'All'} · Method: {f.method || 'All'}</p></div>
      <div className="no-print mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <FilterSelect label="Session" value={f.session} onChange={set('session')} items={opts.sessions} />
        <div className="space-y-1"><Label className="text-xs text-muted-foreground">Month</Label><Input type="month" className="h-9 bg-card" value={f.month} onChange={(e) => setF((x) => ({ ...x, month: e.target.value, from: '', to: '' }))} /></div>
        <div className="space-y-1"><Label className="text-xs text-muted-foreground">From</Label><Input type="date" className="h-9 bg-card" value={f.from} onChange={(e) => setF((x) => ({ ...x, from: e.target.value, month: '' }))} /></div>
        <div className="space-y-1"><Label className="text-xs text-muted-foreground">To</Label><Input type="date" className="h-9 bg-card" value={f.to} onChange={(e) => setF((x) => ({ ...x, to: e.target.value, month: '' }))} /></div>
        <FilterSelect label="Class" value={f.className} onChange={set('className')} items={opts.classes} />
        <FilterSelect label="Method" value={f.method} onChange={set('method')} items={['Cash', 'UPI', 'Bank Transfer']} />
      </div>
      {!d ? <Skeleton className="h-64" /> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Total received" value={inr(d.totals.total)} tone="green" />
            <Stat label="Cash" value={inr(d.totals.cash)} />
            <Stat label="UPI" value={inr(d.totals.upi)} />
            <Stat label="Bank transfer" value={inr(d.totals.bank)} />
            <Stat label="Transactions" value={d.totals.transactions} />
            <Stat label="Students who paid" value={d.totals.students} />
            <Stat label="Total outstanding fees" value={inr(d.totals.outstanding)} tone="red" />
            <Stat label="Awaiting verification (excluded)" value={`${inr(d.totals.awaitingVerification)} (${d.totals.awaitingCount})`} />
          </div>
          {d.payments.length === 0 ? <Empty text="No confirmed payments for this selection." /> : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader><TableRow><TableHead>Payment date</TableHead><TableHead>Receipt no.</TableHead><TableHead>Student name</TableHead><TableHead>Adm. no.</TableHead><TableHead>Class</TableHead><TableHead>Month(s) covered</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Method</TableHead><TableHead>Txn reference</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap">{fmtDate(p.paymentDate)}</TableCell><TableCell>{p.receiptNumber}</TableCell><TableCell>{p.studentName}</TableCell>
                      <TableCell>{p.admissionNumber}</TableCell><TableCell>{p.className}</TableCell><TableCell className="text-xs">{p.monthsLabel}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{inr(p.amount)}</TableCell><TableCell>{p.paymentMethod}</TableCell><TableCell className="text-xs">{p.transactionReference || '—'}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-secondary font-bold"><TableCell colSpan={6}>Total ({d.totals.transactions} transactions)</TableCell><TableCell className="text-right">{inr(d.totals.total)}</TableCell><TableCell colSpan={2} /></TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

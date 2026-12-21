import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDebounce } from 'use-debounce';
import { pendingReport, PendingReportOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Skeleton } from '@project/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { toast } from 'sonner';
import { PageHeader, Stat, inr, StatusBadge, PrintButtons, Letterhead, errMsg, Empty } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';

export default function PendingReport() {
  const { opts } = useOptions();
  const [f, setF] = useState({ session: '', className: '', month: '', search: '' });
  const [ds] = useDebounce(f.search, 300);
  const [d, setD] = useState<PendingReportOutputType | null>(null);
  useEffect(() => {
    setD(null);
    pendingReport({ session: f.session || undefined, className: f.className || undefined, month: f.month || undefined, search: ds || undefined })
      .then(setD).catch((e) => toast.error(errMsg(e)));
  }, [f.session, f.className, f.month, ds]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const csv = () => [['Student', 'Adm No', 'Class', 'Session', 'Month', 'Fee Due', 'Amount Paid', 'Remaining', 'Status'],
    ...(d?.rows ?? []).map((r) => [r.studentName, r.admissionNumber, r.className, r.session, r.month, r.totalDue, r.paid, r.remaining, r.status])];

  return (
    <div className="print-area">
      <PageHeader title="Pending Fee Report" sub="Genuine outstanding balances only — paid and cancelled bills are excluded" actions={<PrintButtons csv={csv} filename="pending-fees.csv" />} />
      <div className="print-only"><Letterhead title="Pending Fees" /><p className="mb-3 text-sm">Session: {f.session || 'All'} · Class: {f.className || 'All'} · Month: {f.month || 'All'}</p></div>
      <div className="no-print mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="col-span-2 space-y-1 md:col-span-1"><Label className="text-xs text-muted-foreground">Student name / adm. no.</Label><Input className="h-9 bg-card" value={f.search} onChange={(e) => set('search')(e.target.value)} /></div>
        <FilterSelect label="Session" value={f.session} onChange={set('session')} items={opts.sessions} />
        <FilterSelect label="Class" value={f.className} onChange={set('className')} items={opts.classes} />
        <FilterSelect label="Month" value={f.month} onChange={set('month')} items={opts.months} />
      </div>
      {!d ? <Skeleton className="h-64" /> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Total outstanding" value={inr(d.totals.outstanding)} tone="red" />
            <Stat label="Students with pending fees" value={d.totals.students} />
            <Stat label="Unpaid months" value={d.totals.unpaid} />
            <Stat label="Partially paid months" value={d.totals.partial} />
          </div>
          {d.rows.length === 0 ? <Empty text="No pending fees for this selection." /> : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader><TableRow><TableHead>Student name</TableHead><TableHead>Adm. no.</TableHead><TableHead>Class</TableHead><TableHead>Month</TableHead><TableHead className="text-right">Fee Due</TableHead><TableHead className="text-right">Amount Paid</TableHead><TableHead className="text-right">Remaining</TableHead><TableHead>Status</TableHead><TableHead className="no-print" /></TableRow></TableHeader>
                <TableBody>{d.rows.map((r) => (
                  <TableRow key={r.billId + r.month}>
                    <TableCell className="font-medium">{r.studentName}</TableCell><TableCell>{r.admissionNumber}</TableCell><TableCell>{r.className}</TableCell>
                    <TableCell>{r.month}<div className="text-xs text-muted-foreground">{r.session}</div></TableCell>
                    <TableCell className="text-right tabular-nums">{inr(r.totalDue)}</TableCell><TableCell className="text-right tabular-nums text-accent">{inr(r.paid)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-destructive">{inr(r.remaining)}</TableCell>
                    <TableCell><StatusBadge status={r.status} /></TableCell>
                    <TableCell className="no-print"><Button asChild size="sm" variant="outline"><Link to={`/ledger/${r.studentId}`}>Ledger</Link></Button></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

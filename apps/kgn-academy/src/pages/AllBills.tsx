import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDebounce } from 'use-debounce';
import { listBills, ListBillsOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Skeleton } from '@project/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { toast } from 'sonner';
import { PageHeader, inr, fmtDate, StatusBadge, PrintButtons, Letterhead, errMsg, Empty } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';

const PAGE = 25;

export default function AllBills() {
  const { opts } = useOptions();
  const [f, setF] = useState({ session: '', className: '', month: '', status: '', search: '' });
  const [dsearch] = useDebounce(f.search, 300);
  const [bills, setBills] = useState<ListBillsOutputType['bills'] | null>(null);
  const [page, setPage] = useState(0);
  useEffect(() => {
    setBills(null); setPage(0);
    listBills({ session: f.session || undefined, className: f.className || undefined, month: f.month || undefined, status: f.status || undefined, search: dsearch || undefined })
      .then((r) => setBills(r.bills)).catch((e) => toast.error(errMsg(e)));
  }, [f.session, f.className, f.month, f.status, dsearch]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const csv = () => [['Bill No', 'Date', 'Student', 'Adm No', 'Class', 'Session', 'Months', 'Total Due', 'Paid', 'Remaining', 'Status'],
    ...(bills ?? []).map((b) => [b.billNumber, b.billDate, b.studentName, b.admissionNumber, b.className, b.session, b.monthsLabel, b.totalDue, b.paid, b.remaining, b.status])];
  const shown = (bills ?? []).slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="print-area">
      <PageHeader title="All Fee Bills" sub={bills ? `${bills.length} bill(s)` : ''} actions={<><Button asChild><Link to="/generate">New bill</Link></Button><PrintButtons csv={csv} filename="fee-bills.csv" /></>} />
      <div className="print-only"><Letterhead title="Fee Bills" /></div>
      <div className="no-print mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="col-span-2 space-y-1 md:col-span-1"><Label className="text-xs text-muted-foreground">Search</Label><Input className="h-9 bg-card" placeholder="Name / adm. no." value={f.search} onChange={(e) => set('search')(e.target.value)} /></div>
        <FilterSelect label="Session" value={f.session} onChange={set('session')} items={opts.sessions} />
        <FilterSelect label="Class" value={f.className} onChange={set('className')} items={opts.classes} />
        <FilterSelect label="Month" value={f.month} onChange={set('month')} items={opts.months} />
        <FilterSelect label="Status" value={f.status} onChange={set('status')} items={['Paid', 'Partially Paid', 'Pending', 'Cancelled']} />
      </div>
      {!bills ? <Skeleton className="h-64" /> : bills.length === 0 ? <Empty text="No bills found." /> : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader><TableRow><TableHead>Bill No.</TableHead><TableHead>Student</TableHead><TableHead>Class</TableHead><TableHead>Months</TableHead><TableHead className="text-right">Total Due</TableHead><TableHead className="text-right">Paid</TableHead><TableHead className="text-right">Remaining</TableHead><TableHead>Status</TableHead><TableHead className="no-print" /></TableRow></TableHeader>
              <TableBody>
                {shown.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell><div className="font-medium">{b.billNumber}</div><div className="text-xs text-muted-foreground">{fmtDate(b.billDate)}</div></TableCell>
                    <TableCell><div>{b.studentName}</div><div className="text-xs text-muted-foreground">{b.admissionNumber}</div></TableCell>
                    <TableCell>{b.className}<div className="text-xs text-muted-foreground">{b.session}</div></TableCell>
                    <TableCell className="max-w-[180px] text-xs">{b.monthsLabel}</TableCell>
                    <TableCell className="text-right tabular-nums">{inr(b.totalDue)}</TableCell>
                    <TableCell className="text-right tabular-nums text-accent">{inr(b.paid)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{inr(b.remaining)}</TableCell>
                    <TableCell><StatusBadge status={b.status} /></TableCell>
                    <TableCell className="no-print"><Button asChild size="sm" variant="outline"><Link to={`/bills/${b.id}`}>Open</Link></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2 text-sm sm:justify-end">
            <span className="text-muted-foreground">Page {page + 1} of {Math.max(1, Math.ceil(bills.length / PAGE))}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</Button>
              <Button size="sm" variant="outline" disabled={(page + 1) * PAGE >= bills.length} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

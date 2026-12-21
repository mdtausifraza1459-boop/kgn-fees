import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listExternalFees, ListExternalFeesOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Skeleton } from '@project/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { Plus, Search, Pencil } from 'lucide-react';
import { useDebounce } from 'use-debounce';
import { toast } from 'sonner';
import { PageHeader, Stat, StatusBadge, Empty, PrintButtons, inr, fmtDate, errMsg } from '../lib/ui';
import ExternalFeeForm from '../components/ExternalFeeForm';

type Bill = ListExternalFeesOutputType['bills'][0];
const PAGE = 25;

export default function ExternalFees() {
  const nav = useNavigate();
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [q, setQ] = useState('');
  const [dq] = useDebounce(q, 300);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Bill | 'new' | null>(null);
  const load = useCallback(() => {
    listExternalFees({ search: dq || undefined }).then((r) => { setBills(r.bills); setPage(0); }).catch((e) => toast.error(errMsg(e)));
  }, [dq]);
  useEffect(load, [load]);

  const active = (bills ?? []).filter((b) => b.status !== 'Cancelled');
  const sum = (f: (b: Bill) => number) => active.reduce((s, b) => s + f(b), 0);
  const rows = (bills ?? []).slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.ceil((bills?.length ?? 0) / PAGE);

  return (
    <div>
      <PageHeader title="External Fees" sub="Extra charges like dress, books and stationery — billed separately from monthly fees"
        actions={<>
          <PrintButtons filename="external-fees.csv" csv={() => [['Bill No', 'Date', 'Student', 'Adm No', 'Class', 'Items', 'Total', 'Paid', 'Balance', 'Status'],
            ...(bills ?? []).map((b) => [b.billNumber, b.billDate, b.studentName, b.admissionNumber, b.className, b.items.map((i) => `${i.name} ${i.amount}`).join('; '), b.totalAmount, b.amountPaid, b.balance, b.status])]} />
          <Button onClick={() => setEditing('new')}><Plus className="mr-2 h-4 w-4" />New external fee</Button>
        </>} />
      <div className="no-print mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <Stat label="Total billed" value={inr(sum((b) => b.totalAmount))} />
        <Stat label="Collected" value={inr(sum((b) => b.amountPaid))} tone="green" />
        <div className="col-span-2 sm:col-span-1"><Stat label="Balance due" value={inr(sum((b) => b.balance))} tone="red" /></div>
      </div>
      <div className="no-print relative mb-3 w-full sm:max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search student, admission no, bill no…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!bills ? <Skeleton className="h-64" /> : bills.length === 0 ? <Empty text="No external fee bills yet." /> : (
        <div className="print-area rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Bill No</TableHead><TableHead>Date</TableHead><TableHead>Student</TableHead><TableHead>Items</TableHead>
              <TableHead className="text-right">Total</TableHead><TableHead className="text-right">Paid</TableHead><TableHead className="text-right">Balance</TableHead><TableHead>Status</TableHead><TableHead className="no-print" /></TableRow></TableHeader>
            <TableBody>{rows.map((b) => (
              <TableRow key={b.id} className="cursor-pointer" onClick={() => nav(`/external-fees/${b.id}`)}>
                <TableCell className="whitespace-nowrap font-medium text-primary">{b.billNumber}</TableCell>
                <TableCell className="whitespace-nowrap">{fmtDate(b.billDate)}</TableCell>
                <TableCell><div className="font-medium">{b.studentName}</div><div className="text-xs text-muted-foreground">{b.admissionNumber} · {b.className}</div></TableCell>
                <TableCell className="max-w-[220px] truncate text-sm">{b.items.map((i) => i.name).join(', ')}</TableCell>
                <TableCell className="text-right tabular-nums">{inr(b.totalAmount)}</TableCell>
                <TableCell className="text-right tabular-nums">{inr(b.amountPaid)}</TableCell>
                <TableCell className="text-right tabular-nums">{inr(b.balance)}</TableCell>
                <TableCell><StatusBadge status={b.status} /></TableCell>
                <TableCell className="no-print">{b.status !== 'Cancelled' && (
                  <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); setEditing(b); }}><Pencil className="h-4 w-4" /></Button>)}</TableCell>
              </TableRow>))}
            </TableBody>
          </Table>
          {pages > 1 && <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t p-3 text-sm sm:justify-end">
            <span>Page {page + 1} of {pages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>}
        </div>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editing === 'new' ? 'New external fee bill' : 'Edit external fee bill'}</DialogTitle></DialogHeader>
          {editing && <ExternalFeeForm bill={editing === 'new' ? undefined : editing} onSaved={() => { setEditing(null); load(); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

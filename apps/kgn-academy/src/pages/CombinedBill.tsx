// Combined Fee Bill — a read-only presentation layer. It only reads the
// existing Monthly Fee ledger and External Fee bills; it never writes anything.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getLedger, listExternalFees, GetLedgerOutputType, ListExternalFeesOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Switch } from '@project/components/ui/switch';
import { Label } from '@project/components/ui/label';
import { ArrowLeft, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Letterhead, PageHeader, StatusBadge, inr, fmtDate, errMsg } from '../lib/ui';
import StudentPicker from '../components/StudentPicker';

const r2 = (n: number) => Math.round(n * 100) / 100;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function Finder() {
  const nav = useNavigate();
  return (
    <div>
      <PageHeader title="Combined Fee Bill" sub="One bill showing a student's Monthly Fee and External Fee together (view & print only)" />
      <StudentPicker onPick={(s) => nav(`/combined-bill/${s.id}`)} />
    </div>
  );
}

export default function CombinedBill() {
  const { studentId } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState<GetLedgerOutputType | null>(null);
  const [ext, setExt] = useState<ListExternalFeesOutputType['bills'] | null>(null);
  const [onlyDue, setOnlyDue] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    setD(null); setExt(null);
    Promise.all([getLedger({ studentId }), listExternalFees({ studentId })])
      .then(([l, x]) => { setD(l); setExt(x.bills.filter((b) => b.status !== 'Cancelled')); })
      .catch((e) => toast.error(errMsg(e)));
  }, [studentId]);

  if (!studentId) return <Finder />;
  if (!d || !ext) return <Skeleton className="h-[600px]" />;

  const s = d.student;
  const months = d.months.filter((m) => !onlyDue || m.remaining > 0);
  const extRows = ext.filter((b) => !onlyDue || b.balance > 0);
  const monthlyDue = d.totals.outstanding;
  const extDue = r2(ext.reduce((t, b) => t + b.balance, 0));

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => nav('/combined-bill')}><ArrowLeft className="mr-2 h-4 w-4" />Change student</Button>
        <Button onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button>
        <div className="flex items-center gap-2"><Switch id="due" checked={onlyDue} onCheckedChange={setOnlyDue} /><Label htmlFor="due">Show only unpaid items</Label></div>
      </div>
      <div className="print-area mx-auto max-w-[210mm] rounded-xl border bg-white p-4 shadow-sm sm:p-8">
        <Letterhead title="Combined Fee Bill" />
        <div className="doc-meta-grid mb-4 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><span className="text-muted-foreground">Student:</span> <b>{s.studentName}</b></div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Date:</span> {fmtDate(today())}</div>
          <div><span className="text-muted-foreground">Admission No:</span> {s.admissionNumber}</div>
          <div className="doc-meta-right sm:text-right"><span className="text-muted-foreground">Class:</span> {s.className} · <span className="text-muted-foreground">Session:</span> {s.academicSession}</div>
        </div>

        <Section tag="Monthly Fee" title="Monthly School Fee">
          {months.length === 0 ? <p className="text-sm text-muted-foreground">No {onlyDue ? 'unpaid ' : ''}monthly fee items.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border text-sm">
                <thead className="bg-primary text-primary-foreground"><tr><th className="p-2 text-left">Bill Type</th><th className="p-2 text-left">Month / Bill No</th><th className="p-2 text-right">Due</th><th className="p-2 text-right">Paid</th><th className="p-2 text-right">Balance</th><th className="p-2 text-left">Status</th></tr></thead>
                <tbody>{months.map((m) => (
                  <tr key={m.billId + m.month} className="border-b">
                    <td className="whitespace-nowrap p-2 text-xs">Monthly Fee</td>
                    <td className="p-2">{m.month} {m.session}<div className="text-xs text-muted-foreground">{m.billNumber}</div></td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums">{inr(m.totalDue)}</td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums">{inr(m.paid)}</td>
                    <td className="whitespace-nowrap p-2 text-right font-semibold tabular-nums">{inr(m.remaining)}</td>
                    <td className="p-2"><StatusBadge status={m.status} /></td>
                  </tr>))}
                </tbody>
              </table>
            </div>
          )}
          <SubTotal label="Monthly Fee outstanding" value={monthlyDue} />
        </Section>

        <Section tag="External Fee" title="Dress, Books, Stationery etc.">
          {extRows.length === 0 ? <p className="text-sm text-muted-foreground">No {onlyDue ? 'unpaid ' : ''}external fee items.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border text-sm">
                <thead className="bg-primary text-primary-foreground"><tr><th className="p-2 text-left">Bill Type</th><th className="p-2 text-left">Bill No / Items</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Paid</th><th className="p-2 text-right">Balance</th><th className="p-2 text-left">Status</th></tr></thead>
                <tbody>{extRows.map((b) => (
                  <tr key={b.id} className="border-b">
                    <td className="whitespace-nowrap p-2 text-xs">External Fee</td>
                    <td className="p-2">{b.billNumber} · {fmtDate(b.billDate)}<div className="text-xs text-muted-foreground">{b.items.map((i) => `${i.name} ${inr(i.amount)}`).join(', ')}</div></td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums">{inr(b.totalAmount)}</td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums">{inr(b.amountPaid)}</td>
                    <td className="whitespace-nowrap p-2 text-right font-semibold tabular-nums">{inr(b.balance)}</td>
                    <td className="p-2"><StatusBadge status={b.status} /></td>
                  </tr>))}
                </tbody>
              </table>
            </div>
          )}
          <SubTotal label="External Fee outstanding" value={extDue} />
        </Section>

        <div className="ml-auto mt-6 w-full max-w-xs border-t-2 border-primary pt-2 text-sm">
          <div className="flex justify-between py-0.5"><span>Monthly Fee balance</span><span className="tabular-nums">{inr(monthlyDue)}</span></div>
          <div className="flex justify-between py-0.5"><span>External Fee balance</span><span className="tabular-nums">{inr(extDue)}</span></div>
          <div className="mt-1 flex justify-between border-t pt-1 text-base font-bold text-primary"><span>Total outstanding</span><span className="tabular-nums">{inr(r2(monthlyDue + extDue))}</span></div>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">Payments for Monthly Fee and External Fee are recorded separately against their own bills.</p>
        <div className="mt-10 flex flex-wrap justify-between gap-4 text-xs text-muted-foreground sm:mt-14"><span>Parent's signature</span><span>Authorised signatory</span></div>
      </div>
    </div>
  );
}

function Section({ tag, title, children }: { tag: string; title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5 break-inside-avoid">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-primary"><span className="rounded bg-primary px-2 py-0.5 text-[10px] uppercase text-primary-foreground">{tag}</span>{title}</h3>
      {children}
    </div>
  );
}

function SubTotal({ label, value }: { label: string; value: number }) {
  return <div className="mt-1 flex justify-end gap-4 text-sm font-semibold"><span>{label}</span><span className="tabular-nums">{inr(value)}</span></div>;
}

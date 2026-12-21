import { ReactNode } from 'react';
import { Badge } from '@project/components/ui/badge';
import { Button } from '@project/components/ui/button';
import { Printer, Download } from 'lucide-react';
import { cn } from '@project/components/lib/utils';

export const LOGO =
  'https://images.fillout.com/orgid-902922/flowpublicid-default/widgetid-default/2A2ihL59c3hkWLkP5MSRbZ/pasted-image-1792750647040-2c6l96cy.jpg';

export const SCHOOL = {
  name: 'KGN ACADEMY',
  tagline: 'Education: Faith & Excellence',
  address: 'Bedma, Babhandih, Palamu, Jharkhand',
  estd: 'Estd. 2025',
};

export const inr = (v: number) =>
  '₹' + (v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtDate = (d?: string) => {
  if (!d) return '—';
  const x = new Date(d.length === 10 ? d + 'T00:00:00' : d);
  return isNaN(x.getTime()) ? d : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const errMsg = (e: unknown) =>
  (e as { userFacingMessage?: string })?.userFacingMessage || (e as Error)?.message || 'Something went wrong';

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Paid: 'bg-accent/15 text-accent border-accent/30',
    Confirmed: 'bg-accent/15 text-accent border-accent/30',
    'Partially Paid': 'bg-amber-100 text-amber-800 border-amber-300',
    'Pending Verification': 'bg-amber-100 text-amber-800 border-amber-300',
    Pending: 'bg-red-50 text-red-700 border-red-200',
    Rejected: 'bg-red-50 text-red-700 border-red-200',
    Cancelled: 'bg-muted text-muted-foreground border-border',
  };
  return <Badge variant="outline" className={cn('whitespace-nowrap font-semibold', map[status])}>{status}</Badge>;
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="no-print mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-primary sm:text-2xl">{title}</h1>
        {sub && <p className="text-xs text-muted-foreground sm:text-sm">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'green' | 'red' | 'blue' }) {
  const c = tone === 'green' ? 'text-accent' : tone === 'red' ? 'text-destructive' : 'text-primary';
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3 shadow-sm sm:p-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:text-xs">{label}</div>
      <div className={cn('mt-1 break-words text-base font-bold tabular-nums sm:text-xl', c)}>{value}</div>
    </div>
  );
}

export function Letterhead({ title }: { title: string }) {
  return (
    <div className="mb-4 border-b-2 border-primary pb-3">
      <div className="letterhead-row flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          <img src={LOGO} alt="KGN Academy" className="h-14 w-14 shrink-0 object-contain sm:h-20 sm:w-20" />
          <div className="min-w-0 flex-1">
            <div className="text-lg font-extrabold tracking-wide text-primary sm:text-2xl">{SCHOOL.name}</div>
            <div className="text-xs italic text-accent">{SCHOOL.tagline}</div>
            <div className="text-[11px] text-muted-foreground sm:text-xs">{SCHOOL.address} · {SCHOOL.estd}</div>
          </div>
        </div>
        <div className="letterhead-badge self-start rounded-md bg-primary px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-foreground sm:self-center sm:py-1.5 sm:text-sm">{title}</div>
      </div>
    </div>
  );
}

export function PrintButtons({ csv, filename }: { csv?: () => (string | number)[][]; filename?: string }) {
  return (
    <>
      <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button>
      {csv && (
        <Button variant="outline" onClick={() => downloadCsv(csv(), filename ?? 'report.csv')}>
          <Download className="mr-2 h-4 w-4" />Download CSV
        </Button>
      )}
    </>
  );
}

export function downloadCsv(rows: (string | number)[][], filename: string) {
  const text = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">{text}</div>;
}

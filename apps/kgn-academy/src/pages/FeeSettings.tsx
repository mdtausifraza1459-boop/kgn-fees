import { useCallback, useEffect, useState } from 'react';
import { getFeeSettings, saveClassFee, manageAdmin, GetFeeSettingsOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Skeleton } from '@project/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader, inr, errMsg } from '../lib/ui';
import { useOptions } from '../lib/options';

export default function FeeSettings() {
  const { opts, reload } = useOptions();
  const [d, setD] = useState<GetFeeSettingsOutputType | null>(null);
  const [cls, setCls] = useState('');
  const [session, setSession] = useState('');
  const [sessionInit, setSessionInit] = useState(false);
  const [fee, setFee] = useState('');
  const [email, setEmail] = useState('');
  useEffect(() => {
    if (!sessionInit && opts.currentSession) {
      setSession(opts.currentSession);
      setSessionInit(true);
    }
  }, [opts.currentSession, sessionInit]);
  const load = useCallback(() => { getFeeSettings({}).then(setD).catch((e) => toast.error(errMsg(e))); }, []);
  useEffect(load, [load]);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); toast.success(msg); load(); reload(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Fee Settings" sub="Class-wise monthly fees and administrator access" />
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
          <div className="mb-1 font-semibold text-primary">Class-wise monthly fee</div>
          <p className="mb-3 text-xs text-muted-foreground">Used when a student has no individual monthly fee set. Changing a fee does not alter bills already generated.</p>
          <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div><Label className="text-xs">Class</Label><Input value={cls} onChange={(e) => setCls(e.target.value)} placeholder="e.g. 5" /></div>
            <div><Label className="text-xs">Session</Label><Input value={session} onChange={(e) => setSession(e.target.value)} placeholder={opts.currentSession || '2026-27'} /></div>
            <div><Label className="text-xs">Monthly fee ₹</Label><Input type="number" value={fee} onChange={(e) => setFee(e.target.value)} /></div>
          </div>
          <Button className="w-full sm:w-auto" disabled={!cls.trim() || !(session || opts.currentSession).trim() || !(Number(fee) > 0)} onClick={() => run(() => saveClassFee({ className: cls, session: (session || opts.currentSession).trim(), monthlyFee: Number(fee) }), 'Fee saved').then(() => { setCls(''); setFee(''); })}>Save fee</Button>
          {!d ? <Skeleton className="mt-4 h-32" /> : (
            <div className="mt-4">
              <Table>
                <TableHeader><TableRow><TableHead>Class</TableHead><TableHead>Session</TableHead><TableHead className="text-right">Monthly fee</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{d.classFees.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.className}</TableCell><TableCell>{c.session}</TableCell><TableCell className="text-right tabular-nums">{inr(c.monthlyFee)}</TableCell>
                    <TableCell className="text-right"><Button size="icon" variant="ghost" onClick={() => run(() => saveClassFee({ id: c.id, className: c.className, session: c.session, monthlyFee: c.monthlyFee, remove: true }), 'Removed')}><Trash2 className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          )}
        </div>
        <div className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
          <div className="mb-1 font-semibold text-primary">Administrators</div>
          <p className="mb-3 text-xs text-muted-foreground">Only these people can see student fee data, generate bills and record or verify payments.</p>
          <div className="mb-4 flex gap-2">
            <Input type="email" className="min-w-0 flex-1" placeholder="admin@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button className="shrink-0" onClick={() => run(() => manageAdmin({ email }), 'Administrator added').then(() => setEmail(''))}>Add</Button>
          </div>
          {d?.admins.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 border-b py-2 text-sm last:border-0">
              <span className="min-w-0 truncate">{a.email}</span>
              <Button size="icon" variant="ghost" className="shrink-0" onClick={() => run(() => manageAdmin({ removeId: a.id }), 'Removed')}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

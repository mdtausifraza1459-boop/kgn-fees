import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { previewBill, generateBill, generateClassBills, PreviewBillOutputType, GenerateClassBillsOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Checkbox } from '@project/components/ui/checkbox';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Input } from '@project/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader, inr, errMsg } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';
import StudentPicker, { StudentT } from '../components/StudentPicker';
import { cn } from '@project/components/lib/utils';

function SessionInput({ value, onChange, sessions }: { value: string; onChange: (v: string) => void; sessions: string[] }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">Academic session (type any, e.g. 2050-51)</Label>
      <Input list="session-list" className="h-9 bg-card" value={value} onChange={(e) => onChange(e.target.value)} placeholder="2026-27" />
      <datalist id="session-list">{sessions.map((s) => <option key={s} value={s} />)}</datalist>
    </div>
  );
}

function MonthGrid({ months, selected, billed, toggle }: { months: string[]; selected: string[]; billed: string[]; toggle: (m: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
      {months.map((m) => {
        const isBilled = billed.includes(m);
        return (
          <label key={m} className={cn('flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm sm:p-2',
            isBilled ? 'cursor-not-allowed bg-muted text-muted-foreground' : selected.includes(m) ? 'border-primary bg-secondary' : 'bg-card')}>
            <Checkbox disabled={isBilled} checked={selected.includes(m)} onCheckedChange={() => toggle(m)} />
            <span className="min-w-0 truncate">{m}{isBilled && <span className="block text-[10px] font-semibold text-accent">Already billed</span>}</span>
          </label>
        );
      })}
    </div>
  );
}

function Individual() {
  const { opts } = useOptions();
  const nav = useNavigate();
  const [student, setStudent] = useState<StudentT | null>(null);
  const [session, setSession] = useState('');
  const [months, setMonths] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState<PreviewBillOutputType | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!student || !/^\d{4}-\d{2}$/.test(session.trim())) {
      setPreview(null);
      return;
    }
    previewBill({ studentId: student.id, session: session.trim(), months }).then(setPreview).catch((e) => toast.error(errMsg(e)));
  }, [student, session, months]);
  const toggle = (m: string) => setMonths((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m]));

  const submit = async () => {
    if (!student) return;
    setBusy(true);
    try {
      const r = await generateBill({ studentId: student.id, session, months, notes });
      toast.success(`Bill ${r.billNumber} generated`);
      nav(`/bills/${r.billId}`);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  if (!student) return <StudentPicker onPick={(s) => { setStudent(s); setSession(s.academicSession || opts.currentSession); setMonths([]); }} />;
  const chargeable = preview?.lines.filter((l) => !l.alreadyBilled) ?? [];
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-3">
        <div className="flex items-start justify-between gap-2 rounded-xl border bg-card p-3 sm:p-4">
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-bold sm:text-lg">{student.studentName}</div>
            <div className="text-xs text-muted-foreground sm:text-sm">Adm. {student.admissionNumber} · Class {student.className} · Father: {student.fatherName || '—'}</div>
          </div>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => { setStudent(null); setPreview(null); }}>Change</Button>
        </div>
        <div className="w-full sm:w-72"><SessionInput value={session} onChange={(v) => { setSession(v); setMonths([]); }} sessions={opts.sessions} /></div>
        <div>
          <Label className="mb-2 block">Select months</Label>
          <MonthGrid months={opts.months} selected={months} billed={preview?.billedMonths ?? []} toggle={toggle} />
        </div>
        <div><Label>Notes (optional)</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      </div>
      <div className="lg:col-span-2">
        <div className="sticky top-20 rounded-xl border bg-card p-4 shadow-sm">
          <div className="mb-3 font-semibold text-primary">Bill breakdown</div>
          {!preview ? <Loader2 className="h-5 w-5 animate-spin" /> : (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Monthly fee</span><span>{inr(preview.monthlyFee)}</span></div>
              {preview.monthlyFee === 0 && <div className="rounded bg-red-50 p-2 text-xs text-destructive">No monthly fee set for this student or class. Set it in Fee Settings or on the student record.</div>}
              <div className="border-t pt-2">
                {preview.lines.length === 0 && <div className="text-muted-foreground">Select one or more months.</div>}
                {preview.lines.map((l) => (
                  <div key={l.month} className={cn('flex justify-between py-0.5', l.alreadyBilled && 'text-muted-foreground line-through')}>
                    <span>{l.month}{l.alreadyBilled && ` (on ${l.billNumber})`}</span><span>{inr(l.fee)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between border-t pt-2"><span>Months total</span><span>{inr(preview.monthsTotal)}</span></div>
              <div className="flex justify-between"><span>Previous outstanding (opening)</span><span>{inr(chargeable.length ? preview.previousBalance : 0)}</span></div>
              <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Total amount due</span><span>{inr(preview.totalDue)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>Amount paid</span><span>{inr(0)}</span></div>
              <div className="flex justify-between font-semibold"><span>Remaining balance</span><span>{inr(preview.totalDue)}</span></div>
              {preview.earlierOutstanding > 0 && (
                <div className="rounded bg-amber-50 p-2 text-xs text-amber-800">This student still owes {inr(preview.earlierOutstanding)} on earlier bills. That remains payable on those bills and is not added again here.</div>
              )}
              <Button className="mt-2 w-full" disabled={busy || chargeable.length === 0 || preview.monthlyFee <= 0} onClick={submit}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Generate bill
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ClassWise() {
  const { opts } = useOptions();
  const [cls, setCls] = useState('');
  const [session, setSession] = useState('');
  const [sessionInit, setSessionInit] = useState(false);
  const [months, setMonths] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<GenerateClassBillsOutputType | null>(null);
  useEffect(() => {
    if (!sessionInit && opts.currentSession) {
      setSession(opts.currentSession);
      setSessionInit(true);
    }
  }, [opts.currentSession, sessionInit]);
  const run = async () => {
    setBusy(true);
    try { const r = await generateClassBills({ className: cls, session, months }); setRes(r); toast.success(`${r.created} bill(s) created`); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <div className="grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2">
        <FilterSelect label="Class" value={cls} onChange={setCls} items={opts.classes} allLabel={null} />
        <SessionInput value={session} onChange={setSession} sessions={opts.sessions} />
      </div>
      <MonthGrid months={opts.months} selected={months} billed={[]} toggle={(m) => setMonths((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m]))} />
      <p className="text-xs text-muted-foreground">Months already billed for a student are skipped automatically, so nobody is charged twice.</p>
      <Button className="w-full sm:w-auto" disabled={busy || !cls || months.length === 0} onClick={run}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Generate for class</Button>
      {res && (
        <div className="rounded-xl border bg-card p-4 text-sm">
          <div className="mb-2 font-semibold">{res.created} created · {res.skipped} skipped</div>
          {res.results.map((r, i) => <div key={i} className="border-b py-1 last:border-0"><b>{r.studentName}</b>: {r.outcome}</div>)}
        </div>
      )}
    </div>
  );
}

export default function GenerateBills() {
  return (
    <div>
      <PageHeader title="Generate Fee Bills" sub="Bill one student for one or more months, or a whole class at once" />
      <Tabs defaultValue="one">
        <TabsList className="mb-4 w-full sm:w-auto"><TabsTrigger value="one" className="flex-1 sm:flex-none">Individual student</TabsTrigger><TabsTrigger value="class" className="flex-1 sm:flex-none">Whole class</TabsTrigger></TabsList>
        <TabsContent value="one"><Individual /></TabsContent>
        <TabsContent value="class"><ClassWise /></TabsContent>
      </Tabs>
    </div>
  );
}

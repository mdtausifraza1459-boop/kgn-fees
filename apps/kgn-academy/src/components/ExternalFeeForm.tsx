import { useState } from 'react';
import { saveExternalFee, ListExternalFeesOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import StudentPicker from './StudentPicker';
import { inr, errMsg } from '../lib/ui';

type Bill = ListExternalFeesOutputType['bills'][0];
type Method = 'Cash' | 'UPI' | 'Bank Transfer';
const PRESETS = ['School Dress', 'Books', 'Copies / Stationery', 'Exam Fee', 'Transport', 'ID Card'];
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export default function ExternalFeeForm({ bill, onSaved }: { bill?: Bill; onSaved: (id: string) => void }) {
  const [student, setStudent] = useState(bill ? { id: bill.studentId, name: `${bill.studentName} · ${bill.className}` } : null);
  const [items, setItems] = useState(bill?.items.map((i) => ({ name: i.name, amount: String(i.amount) })) ?? [{ name: '', amount: '' }]);
  const [date, setDate] = useState(bill?.billDate || today());
  const [paid, setPaid] = useState(bill ? String(bill.amountPaid) : '0');
  const [method, setMethod] = useState<Method>((bill?.paymentMethod as Method) || 'Cash');
  const [notes, setNotes] = useState(bill?.notes ?? '');
  const [busy, setBusy] = useState(false);

  const total = items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const valid = student && items.some((i) => i.name.trim() && Number(i.amount) > 0) && Number(paid) >= 0 && Number(paid) <= total;
  const setItem = (k: number, f: 'name' | 'amount', v: string) => setItems(items.map((it, j) => (j === k ? { ...it, [f]: v } : it)));

  const save = async () => {
    setBusy(true);
    try {
      const r = await saveExternalFee({
        id: bill?.id, studentId: student!.id, billDate: date, amountPaid: Number(paid) || 0, paymentMethod: method, notes,
        items: items.map((i) => ({ name: i.name, amount: Number(i.amount) || 0 })),
      });
      toast.success(bill ? 'Bill updated' : 'External fee bill created');
      onSaved(r.id);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <div>
        <Label>Student</Label>
        {student ? (
          <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border bg-secondary/50 px-3 py-2 text-sm">
            <b className="min-w-0 truncate">{student.name}</b>{!bill && <Button size="sm" variant="ghost" className="shrink-0" onClick={() => setStudent(null)}>Change</Button>}
          </div>
        ) : <div className="mt-1"><StudentPicker onPick={(s) => setStudent({ id: s.id, name: `${s.studentName} · ${s.className}` })} /></div>}
      </div>
      <div>
        <Label>Items</Label>
        <datalist id="ext-presets">{PRESETS.map((p) => <option key={p} value={p} />)}</datalist>
        <div className="mt-1 space-y-2">
          {items.map((it, k) => (
            <div key={k} className="flex items-center gap-2">
              <Input list="ext-presets" className="min-w-0 flex-1" placeholder="e.g. School Dress" value={it.name} onChange={(e) => setItem(k, 'name', e.target.value)} />
              <Input type="number" min={0} placeholder="₹" className="w-24 shrink-0 sm:w-32" value={it.amount} onChange={(e) => setItem(k, 'amount', e.target.value)} />
              <Button variant="ghost" size="icon" className="shrink-0" disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== k))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setItems([...items, { name: '', amount: '' }])}><Plus className="mr-1 h-4 w-4" />Add item</Button>
        </div>
        <div className="mt-2 text-right text-sm">Total: <b>{inr(total)}</b></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><Label>Bill date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><Label>Amount paid</Label><Input type="number" min={0} value={paid} onChange={(e) => setPaid(e.target.value)} />
          {Number(paid) > total && <p className="mt-1 text-xs text-destructive">More than total</p>}</div>
        <div><Label>Payment method</Label>
          <Select value={method} onValueChange={(v) => setMethod(v as Method)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{['Cash', 'UPI', 'Bank Transfer'].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select></div>
      </div>
      <div><Label>Notes</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      <Button className="w-full" disabled={!valid || busy} onClick={save}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{bill ? 'Save changes' : 'Create bill'}</Button>
    </div>
  );
}

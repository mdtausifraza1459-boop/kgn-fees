import { useState } from 'react';
import { recordPayment } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Checkbox } from '@project/components/ui/checkbox';
import { DatePicker } from '@project/components/ui/date-picker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { inr, errMsg } from '../lib/ui';

type Method = 'Cash' | 'UPI' | 'Bank Transfer';

export default function PaymentForm({ billId, maxAmount, onDone }: { billId: string; maxAmount: number; onDone: (paymentId: string) => void }) {
  const [amount, setAmount] = useState(String(maxAmount));
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [method, setMethod] = useState<Method>('Cash');
  const [ref, setRef] = useState('');
  const [notes, setNotes] = useState('');
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const amt = Number(amount);
  const errors: string[] = [];
  if (!(amt > 0)) errors.push('Enter an amount greater than zero.');
  if (amt > maxAmount + 0.001) errors.push(`Amount cannot exceed ${inr(maxAmount)}.`);
  if (method !== 'Cash' && !ref.trim()) errors.push('Transaction reference is required.');
  if (!date) errors.push('Select a payment date.');

  const submit = async () => {
    setBusy(true);
    try {
      const r = await recordPayment({
        billId, amount: amt, paymentDate: format(date!, 'yyyy-MM-dd'), paymentMethod: method,
        transactionReference: ref, notes, verified: method !== 'Cash' ? verified : undefined,
      });
      toast.success(`Receipt ${r.receiptNumber} — ${r.paymentStatus}`);
      onDone(r.paymentId);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      <div className="text-sm text-muted-foreground">Payable now: <b className="text-foreground">{inr(maxAmount)}</b></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Amount (₹)</Label><Input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div><Label>Payment date</Label><DatePicker value={date} onChange={setDate} /></div>
        <div><Label>Payment method</Label>
          <Select value={method} onValueChange={(v) => setMethod(v as Method)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{(['Cash', 'UPI', 'Bank Transfer'] as Method[]).map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div><Label>Transaction reference {method === 'Cash' && '(optional)'}</Label><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={method === 'UPI' ? 'UPI ref / UTR' : ''} /></div>
      </div>
      <div><Label>Notes</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      {method !== 'Cash' && (
        <label className="flex items-start gap-2 rounded-lg border bg-secondary/60 p-3 text-sm">
          <Checkbox checked={verified} onCheckedChange={(v) => setVerified(v === true)} className="mt-0.5" />
          <span>I have checked this amount in the bank/UPI statement. Leave unticked to save it as <b>Pending Verification</b> — it won't reduce the balance until confirmed.</span>
        </label>
      )}
      {errors.length > 0 && amount !== '' && <ul className="text-xs text-destructive">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <Button className="w-full bg-accent hover:bg-accent/90" disabled={busy || errors.length > 0} onClick={submit}>
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Record payment
      </Button>
    </div>
  );
}

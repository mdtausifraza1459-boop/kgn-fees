import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { getOptions, GetOptionsOutputType } from './api';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Label } from '@project/components/ui/label';

const empty: GetOptionsOutputType = { sessions: [], classes: [], currentSession: '', months: [] };
const Ctx = createContext<{ opts: GetOptionsOutputType; reload: () => void }>({ opts: empty, reload: () => {} });

export function OptionsProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState(empty);
  const reload = useCallback(() => { getOptions({}).then(setOpts).catch(() => {}); }, []);
  useEffect(reload, [reload]);
  return <Ctx.Provider value={{ opts, reload }}>{children}</Ctx.Provider>;
}
export const useOptions = () => useContext(Ctx);

const ALL = '__all';
export function FilterSelect({ label, value, onChange, items, allLabel = 'All' }: {
  label: string; value: string; onChange: (v: string) => void; items: string[]; allLabel?: string | null;
}) {
  const selectValue = allLabel === null ? (value || undefined) : (value || ALL);
  return (
    <div className="space-y-1">
      {label && <Label className="text-xs text-muted-foreground">{label}</Label>}
      <Select value={selectValue} onValueChange={(v) => onChange(v === ALL ? '' : v)}>
        <SelectTrigger className="h-9 bg-card"><SelectValue placeholder={allLabel === null ? 'Select…' : allLabel} /></SelectTrigger>
        <SelectContent>
          {allLabel !== null && <SelectItem value={ALL}>{allLabel}</SelectItem>}
          {items.filter(Boolean).map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

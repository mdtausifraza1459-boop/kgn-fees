import { useEffect, useState } from 'react';
import { useDebounce } from 'use-debounce';
import { listStudents, ListStudentsOutputType } from '../lib/api';
import { Input } from '@project/components/ui/input';
import { Search } from 'lucide-react';

export type StudentT = ListStudentsOutputType['students'][0];

export default function StudentPicker({ onPick, className, session }: { onPick: (s: StudentT) => void; className?: string; session?: string }) {
  const [q, setQ] = useState('');
  const [dq] = useDebounce(q, 300);
  const [list, setList] = useState<StudentT[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    listStudents({ search: dq || undefined, className: className || undefined, session: session || undefined })
      .then((r) => setList(r.students)).catch(() => setList([])).finally(() => setLoading(false));
  }, [dq, className, session]);
  return (
    <div className="rounded-xl border bg-card">
      <div className="relative border-b p-2">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="border-0 pl-9 shadow-none focus-visible:ring-0" placeholder="Search by name or admission number…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="max-h-72 overflow-y-auto">
        {loading && <div className="p-4 text-sm text-muted-foreground">Searching…</div>}
        {!loading && list.length === 0 && <div className="p-4 text-sm text-muted-foreground">No students found.</div>}
        {!loading && list.slice(0, 100).map((s) => (
          <button key={s.id} type="button" onClick={() => onPick(s)} className="flex w-full items-center justify-between gap-3 border-b px-3 py-3 text-left last:border-0 hover:bg-secondary active:bg-secondary sm:px-4 sm:py-2.5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{s.studentName}</div>
              <div className="truncate text-xs text-muted-foreground">Adm. {s.admissionNumber} · Father: {s.fatherName || '—'}</div>
            </div>
            <div className="shrink-0 text-right text-xs text-muted-foreground">Class {s.className}<br />{s.academicSession}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

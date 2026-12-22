import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDebounce } from 'use-debounce';
import { listStudents, saveStudent, deleteStudent, ListStudentsOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Skeleton } from '@project/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@project/components/ui/alert-dialog';
import { Plus, Pencil, Trash2, Camera, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { uploadImageMedia, deleteStudentPhoto, readFileAsDataUrl } from '../shims/zite-api';
import { PageHeader, inr, errMsg, Empty, PrintButtons } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';

type S = ListStudentsOutputType['students'][0];
const fallbackSession = () => {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
};
const blank = (session: string): S => ({ id: '', studentName: '', admissionNumber: '', className: '', academicSession: session || fallbackSession(), fatherName: '', motherName: '', phone: '', address: '', dateOfBirth: '', admissionDate: '', monthlyFee: 0, openingBalance: 0, status: 'Active', photoUrl: '' });

const STD_CLASSES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

function ClassPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { opts } = useOptions();
  const list = Array.from(new Set([...STD_CLASSES, ...opts.classes, ...(value ? [value] : [])].filter(Boolean)));
  const [custom, setCustom] = useState(false);
  if (custom) {
    return (
      <div className="flex gap-2">
        <Input autoFocus placeholder="Type class name" value={value} onChange={(e) => onChange(e.target.value)} />
        <Button type="button" variant="outline" onClick={() => setCustom(false)}>List</Button>
      </div>
    );
  }
  return (
    <Select value={value || undefined} onValueChange={(v) => (v === '__new' ? (onChange(''), setCustom(true)) : onChange(v))}>
      <SelectTrigger><SelectValue placeholder="Select class" /></SelectTrigger>
      <SelectContent>
        {list.map((c) => <SelectItem key={c} value={c}>Class {c}</SelectItem>)}
        <SelectItem value="__new">+ Add another class…</SelectItem>
      </SelectContent>
    </Select>
  );
}

function StudentForm({ init, onSaved }: { init: S; onSaved: () => void }) {
  const [s, setS] = useState(init);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const f = (k: keyof S, type = 'text') => (
    <Input type={type} value={String(s[k] ?? '')} onChange={(e) => setS({ ...s, [k]: type === 'number' ? Number(e.target.value) : e.target.value })} />
  );
  const valid = s.studentName.trim() && s.className.trim() && s.academicSession.trim();
  const save = async () => {
    setBusy(true);
    try { await saveStudent({ ...s, id: s.id || undefined }); toast.success('Student saved'); onSaved(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !s.id) return;
    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await uploadImageMedia({ target: 'student', studentId: s.id, fileName: file.name, dataUrl });
      setS((prev) => ({ ...prev, photoUrl: res.url }));
      toast.success('Student photo uploaded to ImageKit.');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setUploading(false);
    }
  };
  const handleRemovePhoto = async () => {
    if (!s.id || !s.photoUrl) return;
    setUploading(true);
    try {
      await deleteStudentPhoto(s.id);
      setS((prev) => ({ ...prev, photoUrl: '' }));
      toast.success('Photo removed.');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
        {s.photoUrl ? (
          <img src={s.photoUrl} alt={s.studentName || 'Student'} className="h-14 w-14 rounded-lg border object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed bg-card text-muted-foreground">
            <Camera className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-primary">Student Photo (ImageKit)</div>
          {s.id ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Label htmlFor={`photo-${s.id}`} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-secondary">
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                {uploading ? 'Uploading…' : s.photoUrl ? 'Change photo' : 'Upload photo'}
              </Label>
              <Input id={`photo-${s.id}`} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={handlePhotoChange} />
              {s.photoUrl && (
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-destructive" disabled={uploading} onClick={handleRemovePhoto}>
                  <X className="mr-1 h-3.5 w-3.5" />Remove
                </Button>
              )}
            </div>
          ) : (
            <p className="mt-0.5 text-[11px] text-muted-foreground">Save the student first, then reopen Edit to upload a photo.</p>
          )}
        </div>
      </div>
      <div><Label>Student name *</Label>{f('studentName')}</div>
      <div><Label>Admission number</Label>{f('admissionNumber')}</div>
      <div><Label>Class *</Label><ClassPicker value={s.className} onChange={(v) => setS({ ...s, className: v })} /></div>
      <div><Label>Academic session *</Label>{f('academicSession')}</div>
      <div><Label>Father's name</Label>{f('fatherName')}</div>
      <div><Label>Mother's name</Label>{f('motherName')}</div>
      <div><Label>Phone</Label>{f('phone')}</div>
      <div><Label>Date of birth</Label>{f('dateOfBirth', 'date')}</div>
      <div><Label>Admission date</Label>{f('admissionDate', 'date')}</div>
      <div><Label>Status</Label><FilterSelect label="" value={s.status} onChange={(v) => setS({ ...s, status: v })} items={['Active', 'Inactive']} allLabel={null} /></div>
      <div><Label>Monthly fee ₹ (blank = class fee)</Label>{f('monthlyFee', 'number')}</div>
      <div><Label>Opening outstanding balance ₹</Label>{f('openingBalance', 'number')}</div>
      <div className="sm:col-span-2"><Label>Address</Label>{f('address')}</div>
      {!valid && <p className="text-xs text-destructive sm:col-span-2">Name, class and session are required.</p>}
      <Button className="sm:col-span-2" disabled={!valid || busy} onClick={save}>Save student</Button>
    </div>
  );
}

export default function Admissions() {
  const { opts, reload } = useOptions();
  const [q, setQ] = useState('');
  const [dq] = useDebounce(q, 300);
  const [cls, setCls] = useState('');
  const [session, setSession] = useState('');
  const [rows, setRows] = useState<S[] | null>(null);
  const [edit, setEdit] = useState<S | null>(null);
  const [del, setDel] = useState<S | null>(null);
  const load = useCallback(() => {
    listStudents({ search: dq || undefined, className: cls || undefined, session: session || undefined }).then((r) => setRows(r.students)).catch((e) => toast.error(errMsg(e)));
  }, [dq, cls, session]);
  useEffect(load, [load]);
  const csv = () => [['Name', 'Adm No', 'Class', 'Session', 'Father', 'Phone', 'Monthly Fee', 'Status'], ...(rows ?? []).map((s) => [s.studentName, s.admissionNumber, s.className, s.academicSession, s.fatherName, s.phone, s.monthlyFee, s.status])];

  return (
    <div>
      <PageHeader title="Students & Admissions" sub={rows ? `${rows.length} student(s)` : ''} actions={<><Button onClick={() => setEdit(blank(opts.currentSession))}><Plus className="mr-2 h-4 w-4" />New admission</Button><PrintButtons csv={csv} filename="students.csv" /></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="col-span-2 space-y-1"><Label className="text-xs text-muted-foreground">Search</Label><Input className="h-9 bg-card" placeholder="Name, admission no. or father's name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <FilterSelect label="Class" value={cls} onChange={setCls} items={opts.classes} />
        <FilterSelect label="Session" value={session} onChange={setSession} items={opts.sessions} />
      </div>
      {!rows ? <Skeleton className="h-64" /> : rows.length === 0 ? <Empty text="No students yet. Add the first admission." /> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Adm. no.</TableHead><TableHead>Class</TableHead><TableHead>Session</TableHead><TableHead>Father</TableHead><TableHead>Phone</TableHead><TableHead className="text-right">Monthly fee</TableHead><TableHead>Status</TableHead><TableHead className="no-print" /></TableRow></TableHeader>
            <TableBody>{rows.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium">
                  <Link className="inline-flex items-center gap-2 hover:underline" to={`/ledger/${s.id}`}>
                    {s.photoUrl && <img src={s.photoUrl} alt="" className="h-7 w-7 shrink-0 rounded-full border object-cover" />}
                    <span>{s.studentName}</span>
                  </Link>
                </TableCell>
                <TableCell>{s.admissionNumber}</TableCell><TableCell>{s.className}</TableCell><TableCell>{s.academicSession}</TableCell>
                <TableCell>{s.fatherName}</TableCell><TableCell>{s.phone}</TableCell>
                <TableCell className="text-right">{s.monthlyFee ? inr(s.monthlyFee) : <span className="text-xs text-muted-foreground">Class fee</span>}</TableCell>
                <TableCell>{s.status}</TableCell>
                <TableCell className="no-print whitespace-nowrap">
                  <Button size="icon" variant="ghost" onClick={() => setEdit(s)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => setDel(s)}><Trash2 className="h-4 w-4" /></Button>
                </TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{edit?.id ? 'Edit student' : 'New admission'}</DialogTitle></DialogHeader>
          {edit && <StudentForm init={edit} onSaved={() => { setEdit(null); load(); reload(); }} />}
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete {del?.studentName}?</AlertDialogTitle>
            <AlertDialogDescription>Only students with no fee history can be deleted. Otherwise mark them Inactive.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={async () => { try { await deleteStudent({ id: del!.id }); toast.success('Deleted'); load(); } catch (e) { toast.error(errMsg(e)); } }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

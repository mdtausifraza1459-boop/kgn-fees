import { useCallback, useEffect, useState } from 'react';
import { useAuth } from 'zitejs/auth';
import { getFeeSettings, saveClassFee, manageAdmin, GetFeeSettingsOutputType } from '../lib/api';
import {
  getConfigStatus,
  getTursoStatus,
  seedTursoData,
  uploadImageMedia,
  readFileAsDataUrl,
  type ConfigStatus,
} from '../shims/zite-api';
import { Badge } from '@project/components/ui/badge';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Skeleton } from '@project/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ImagePlus,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader, inr, errMsg } from '../lib/ui';
import { useOptions } from '../lib/options';
import { useBranding } from '../lib/branding';

type AdminAccount = GetFeeSettingsOutputType['admins'][0];

export default function FeeSettings() {
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin);
  const { opts, reload } = useOptions();
  const { logoUrl, setLogoUrl } = useBranding();

  const [d, setD] = useState<GetFeeSettingsOutputType | null>(null);
  const [cls, setCls] = useState('');
  const [session, setSession] = useState('');
  const [sessionInit, setSessionInit] = useState(false);
  const [fee, setFee] = useState('');

  // Create new account fields
  const [acctName, setAcctName] = useState('');
  const [acctEmail, setAcctEmail] = useState('');
  const [acctPassword, setAcctPassword] = useState('');
  const [acctRole, setAcctRole] = useState<'Administrator' | 'Staff'>('Administrator');
  const [creatingAcct, setCreatingAcct] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const [cfg, setCfg] = useState<ConfigStatus | null>(null);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (!sessionInit && opts.currentSession) {
      setSession(opts.currentSession);
      setSessionInit(true);
    }
  }, [opts.currentSession, sessionInit]);

  const load = useCallback(() => {
    getFeeSettings({}).then(setD).catch((e) => toast.error(errMsg(e)));
  }, []);

  const loadCloud = useCallback(() => {
    getConfigStatus().then(setCfg).catch(() => {});
    getTursoStatus().then((r) => setCounts(r.counts)).catch(() => {});
  }, []);

  useEffect(load, [load]);
  useEffect(loadCloud, [loadCloud]);

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); toast.success(msg); load(); reload(); } catch (e) { toast.error(errMsg(e)); }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedTursoData();
      setCounts(res.counts);
      const totalInserted = Object.values(res.inserted).reduce((a, b) => a + b, 0);
      toast.success(
        totalInserted > 0
          ? `Imported ${totalInserted} new record(s) into Turso.`
          : 'Turso is already synced with all existing records.'
      );
      load();
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSeeding(false);
    }
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await uploadImageMedia({ target: 'logo', fileName: file.name, dataUrl });
      setLogoUrl(res.url);
      toast.success('School logo updated on ImageKit.');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acctEmail.trim() || acctPassword.trim().length < 8) {
      toast.error('Valid email and at least 8-character password are required.');
      return;
    }
    setCreatingAcct(true);
    try {
      await manageAdmin({
        email: acctEmail.trim(),
        name: acctName.trim(),
        password: acctPassword.trim(),
        role: acctRole,
      });
      toast.success('Account created successfully.');
      setAcctName('');
      setAcctEmail('');
      setAcctPassword('');
      setAcctRole('Administrator');
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setCreatingAcct(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || resetPassword.trim().length < 8) {
      toast.error('New password must be at least 8 characters long.');
      return;
    }
    setResetting(true);
    try {
      await manageAdmin({
        updateId: resetTarget.id,
        password: resetPassword.trim(),
      });
      toast.success(`Password updated for ${resetTarget.email}`);
      setResetTarget(null);
      setResetPassword('');
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setResetting(false);
    }
  };

  const badge = (ok?: boolean) => (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${ok ? 'text-emerald-700' : 'text-amber-700'}`}>
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
      {ok ? 'Connected' : 'Setup required'}
    </span>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader title="Fee Settings" sub="Class-wise monthly fees, user accounts, Turso database & ImageKit media" />

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-primary">
              <Database className="h-4 w-4" />Turso Cloud Database
            </div>
            {badge(cfg?.tursoConfigured)}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            All student, bill, payment, and user account records are stored securely in Turso. Use the sync button to import the existing academy CSV records without duplicating rows.
          </p>
          {counts && (
            <div className="mb-3 grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-2.5 text-xs sm:grid-cols-3">
              <div><span className="text-muted-foreground">Students:</span> <strong>{counts.students ?? 0}</strong></div>
              <div><span className="text-muted-foreground">Fee bills:</span> <strong>{counts.fee_bills ?? 0}</strong></div>
              <div><span className="text-muted-foreground">Payments:</span> <strong>{counts.payments ?? 0}</strong></div>
              <div><span className="text-muted-foreground">Class fees:</span> <strong>{counts.class_fees ?? 0}</strong></div>
              <div><span className="text-muted-foreground">External bills:</span> <strong>{counts.external_fee_bills ?? 0}</strong></div>
              <div><span className="text-muted-foreground">Accounts:</span> <strong>{counts.admins ?? 0}</strong></div>
            </div>
          )}
          <Button className="w-full sm:w-auto" disabled={seeding || !cfg?.tursoConfigured} onClick={handleSeed}>
            {seeding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {seeding ? 'Importing data…' : 'Sync / Import Existing Data to Turso'}
          </Button>
        </div>

        <div className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-primary">
              <ImagePlus className="h-4 w-4" />School Logo (ImageKit)
            </div>
            {badge(cfg?.imagekitConfigured)}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Uploaded logos are stored on ImageKit (JPEG, PNG, or WEBP, max 5 MB) and automatically used on receipts, bills, sidebar, and login screen.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <img src={logoUrl} alt="School logo" className="h-16 w-16 rounded-lg border bg-white object-contain p-1" />
            <div>
              <Label htmlFor="logo-upload" className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-secondary px-3 py-2 text-xs font-medium hover:bg-secondary/80">
                {uploadingLogo ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {uploadingLogo ? 'Uploading…' : 'Upload new logo'}
              </Label>
              <Input
                id="logo-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploadingLogo || !cfg?.imagekitConfigured || !cfg?.tursoConfigured}
                onChange={handleLogoFile}
              />
              {(!cfg?.imagekitConfigured || !cfg?.tursoConfigured) && (
                <p className="mt-1.5 text-[11px] text-amber-700">Connect Turso & ImageKit secrets to enable uploads.</p>
              )}
            </div>
          </div>
        </div>
      </div>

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
          <div className="mb-1 flex items-center gap-2 font-semibold text-primary">
            <ShieldCheck className="h-4 w-4" />User Accounts & Access
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Primary admin <strong>mdtausifraza1459@gmail.com</strong> can create accounts, set or reset passwords, and remove users.
          </p>

          {isSuperAdmin ? (
            <form onSubmit={handleCreateAccount} className="mb-4 space-y-2.5 rounded-lg border bg-muted/30 p-3">
              <div className="text-xs font-semibold text-primary">Create new account</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Full name</Label>
                  <Input placeholder="e.g. Sabir Ali" value={acctName} onChange={(e) => setAcctName(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">Role</Label>
                  <Select value={acctRole} onValueChange={(v) => setAcctRole(v as 'Administrator' | 'Staff')}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Administrator">Administrator</SelectItem>
                      <SelectItem value="Staff">Staff</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Email / Username *</Label>
                  <Input type="email" placeholder="user@gmail.com" value={acctEmail} onChange={(e) => setAcctEmail(e.target.value)} required />
                </div>
                <div>
                  <Label className="text-xs">Password (min 8 chars) *</Label>
                  <Input type="password" placeholder="Set password" value={acctPassword} onChange={(e) => setAcctPassword(e.target.value)} minLength={8} required />
                </div>
              </div>
              <Button type="submit" size="sm" className="w-full sm:w-auto" disabled={creatingAcct}>
                {creatingAcct ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
                {creatingAcct ? 'Creating…' : 'Create account'}
              </Button>
            </form>
          ) : (
            <div className="mb-4 rounded-lg border border-dashed p-2.5 text-xs text-muted-foreground">
              Only the primary admin (mdtausifraza1459@gmail.com) can create, reset, or remove accounts.
            </div>
          )}

          {!d ? <Skeleton className="h-24" /> : (
            <div className="divide-y">
              {d.admins.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-medium">{a.name || a.email}</span>
                      {a.isPrimary ? (
                        <Badge variant="outline" className="border-primary/40 bg-primary/10 text-[10px] text-primary">Primary Admin</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">{a.role}</Badge>
                      )}
                      {!a.isPrimary && !a.hasPassword && (
                        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] text-amber-800">Set password</Badge>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{a.email}</div>
                  </div>
                  {isSuperAdmin && !a.isPrimary && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Set or reset password"
                        onClick={() => { setResetTarget(a); setResetPassword(''); }}
                      >
                        <KeyRound className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Remove account"
                        onClick={() => run(() => manageAdmin({ removeId: a.id }), 'Account removed')}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Set password for account</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-3">
            <p className="break-words text-xs text-muted-foreground">{resetTarget?.email}</p>
            <div>
              <Label className="text-xs">New password (min 8 characters)</Label>
              <Input
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                minLength={8}
                autoFocus
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={resetting || resetPassword.trim().length < 8}>
                {resetting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save password
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

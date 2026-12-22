import { useEffect, useState, type FormEvent } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth, loginWithPassword, logout } from 'zitejs/auth';
import { getMe, getConfigStatus, type ConfigStatus } from './shims/zite-api';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { CheckCircle2, Eye, EyeOff, Loader2, LogIn, ShieldAlert, AlertTriangle } from 'lucide-react';
import { SCHOOL } from './lib/ui';
import { BrandingProvider, useBranding } from './lib/branding';
import { OptionsProvider } from './lib/options';
import AdminLayout from './components/AdminLayout';
import FeeDashboard from './pages/FeeDashboard';
import GenerateBills from './pages/GenerateBills';
import StudentLedger from './pages/StudentLedger';
import AllBills from './pages/AllBills';
import RecordPayments from './pages/RecordPayments';
import PaymentHistory from './pages/PaymentHistory';
import CollectionReport from './pages/CollectionReport';
import PendingReport from './pages/PendingReport';
import FeeSettings from './pages/FeeSettings';
import Admissions from './pages/Admissions';
import BillView from './pages/BillView';
import ReceiptView from './pages/ReceiptView';
import ExternalFees from './pages/ExternalFees';
import CombinedBill from './pages/CombinedBill';
import ExternalFeeBill from './pages/ExternalFeeBill';

function Watercolor({ children }: { children: React.ReactNode }) {
  const { logoUrl } = useBranding();
  return (
    <div className="watercolor-bg relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <img src={logoUrl} alt="" aria-hidden className="watercolor-logo pointer-events-none absolute left-1/2 top-1/2 w-[140vmin] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-[0.10]" />
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  );
}

function StatusRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className={`inline-flex items-center gap-1 font-medium ${ok ? 'text-emerald-700' : 'text-amber-700'}`}>
        {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
        {ok ? 'Ready' : 'Key needed'}
      </span>
    </div>
  );
}

function LoginPage() {
  const { logoUrl } = useBranding();
  const [status, setStatus] = useState<ConfigStatus | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getConfigStatus().then(setStatus).catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const res = await loginWithPassword(email.trim(), password);
      if (!res.ok && res.error) setError(res.error);
    } finally {
      setBusy(false);
    }
  };

  const missingAny = status && (!status.adminPasswordConfigured || !status.tursoConfigured || !status.imagekitConfigured);

  return (
    <Watercolor>
      <div className="rounded-2xl border border-white/60 bg-white/85 p-5 shadow-2xl backdrop-blur-md sm:p-8">
        <div className="text-center">
          <img src={logoUrl} alt="KGN Academy logo" className="mx-auto h-24 w-24 object-contain sm:h-28 sm:w-28" />
          <h1 className="font-display mt-3 text-2xl font-bold text-primary sm:text-3xl">{SCHOOL.name}</h1>
          <p className="text-sm italic text-accent">{SCHOOL.tagline}</p>
          <p className="mt-1 text-xs text-muted-foreground">{SCHOOL.address}</p>
          <div className="my-5 h-px bg-border" />
          <div className="mb-4 text-xs font-bold uppercase tracking-widest text-primary">Official Admin Portal</div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-left">
          <div className="space-y-1.5">
            <Label htmlFor="login-email" className="text-xs font-medium">Email / Username</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder={status?.primaryAdminEmail || 'mdtausifraza1459@gmail.com'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="login-password" className="text-xs font-medium">Password</Label>
            <div className="relative">
              <Input
                id="login-password"
                type={showPwd ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                className="pr-10"
                required
              />
              <button
                type="button"
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                onClick={() => setShowPwd((v) => !v)}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        {missingAny && (
          <div className="mt-5 space-y-2 rounded-xl border bg-muted/40 p-3 text-left">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">Service setup status</div>
            <StatusRow label="Admin Password" ok={status.adminPasswordConfigured} />
            <StatusRow label="Turso Database" ok={status.tursoConfigured} />
            <StatusRow label="ImageKit Media" ok={status.imagekitConfigured} />
            <p className="pt-1 text-[11px] text-muted-foreground">
              Add missing keys in <strong>Settings &gt; Secrets</strong> to activate login, cloud database, and image uploads.
            </p>
          </div>
        )}
      </div>
    </Watercolor>
  );
}

function Denied({ email }: { email: string }) {
  return (
    <Watercolor>
      <div className="rounded-2xl bg-white/85 p-5 text-center shadow-xl backdrop-blur sm:p-8">
        <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
        <h2 className="mt-3 text-xl font-bold text-primary">Access restricted</h2>
        <p className="mt-2 break-words text-sm text-muted-foreground">{email} does not have access to this portal.</p>
        <Button variant="outline" className="mt-6" onClick={() => logout()}>Sign out</Button>
      </div>
    </Watercolor>
  );
}

function AppShell() {
  const { user, isLoading } = useAuth();
  const [admin, setAdmin] = useState<{ isAdmin: boolean; email: string } | null>(null);

  useEffect(() => {
    if (!user) {
      setAdmin(null);
      return;
    }
    getMe({}).then(setAdmin).catch(() => setAdmin({ isAdmin: false, email: user.email }));
  }, [user]);

  if (isLoading || (user && !admin)) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (!user) return <LoginPage />;
  if (!admin?.isAdmin) return <Denied email={admin?.email ?? user.email} />;

  return (
    <OptionsProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AdminLayout />}>
            <Route path="/" element={<FeeDashboard />} />
            <Route path="/admissions" element={<Admissions />} />
            <Route path="/generate" element={<GenerateBills />} />
            <Route path="/ledger" element={<StudentLedger />} />
            <Route path="/ledger/:studentId" element={<StudentLedger />} />
            <Route path="/bills" element={<AllBills />} />
            <Route path="/bills/:billId" element={<BillView />} />
            <Route path="/payments/new" element={<RecordPayments />} />
            <Route path="/payments" element={<PaymentHistory />} />
            <Route path="/receipts/:paymentId" element={<ReceiptView />} />
            <Route path="/reports/collection" element={<CollectionReport />} />
            <Route path="/reports/pending" element={<PendingReport />} />
            <Route path="/settings" element={<FeeSettings />} />
            <Route path="/external-fees" element={<ExternalFees />} />
            <Route path="/combined-bill" element={<CombinedBill />} />
            <Route path="/combined-bill/:studentId" element={<CombinedBill />} />
            <Route path="/external-fees/:id" element={<ExternalFeeBill />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster />
    </OptionsProvider>
  );
}

export default function App() {
  return (
    <BrandingProvider>
      <AppShell />
    </BrandingProvider>
  );
}

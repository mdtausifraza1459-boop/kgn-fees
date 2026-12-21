import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth, loginWithRedirect, logout } from 'zitejs/auth';
import { getMe } from './lib/api';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { Loader2, Mail, ShieldAlert } from 'lucide-react';
import { LOGO, SCHOOL } from './lib/ui';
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
  return (
    <div className="watercolor-bg relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <img src={LOGO} alt="" aria-hidden className="watercolor-logo pointer-events-none absolute left-1/2 top-1/2 w-[140vmin] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-[0.10]" />
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  );
}

function LoginPage() {
  return (
    <Watercolor>
      <div className="rounded-2xl border border-white/60 bg-white/80 p-5 text-center shadow-2xl backdrop-blur-md sm:p-8">
        <img src={LOGO} alt="KGN Academy logo" className="mx-auto h-24 w-24 object-contain sm:h-32 sm:w-32" />
        <h1 className="font-display mt-4 text-2xl font-bold text-primary sm:text-3xl">{SCHOOL.name}</h1>
        <p className="text-sm italic text-accent">{SCHOOL.tagline}</p>
        <p className="mt-1 text-xs text-muted-foreground">{SCHOOL.address}</p>
        <div className="my-5 h-px bg-border sm:my-6" />
        <div className="mb-1 text-xs font-bold uppercase tracking-widest text-primary">Official Admin Portal</div>
        <p className="mb-4 text-sm text-muted-foreground">Sign in with your authorised Gmail. A one-time login link will be sent to your inbox.</p>
        <Button size="lg" className="w-full" onClick={() => loginWithRedirect()}>
          <Mail className="mr-2 h-4 w-4" />Sign in with Gmail
        </Button>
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
        <p className="mt-2 break-words text-sm text-muted-foreground">{email} is not an authorised Gmail for this portal.</p>
        <Button variant="outline" className="mt-6" onClick={() => logout()}>Sign out</Button>
      </div>
    </Watercolor>
  );
}

export default function App() {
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

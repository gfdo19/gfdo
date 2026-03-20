import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { isAdministrator } from "@/lib/auth";
import ErrorBoundary from "@/components/ErrorBoundary";
import PageLoader from "@/components/PageLoader";

// Core pages - direct import (no loading spinner)
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Members from "./pages/Members";
import MemberProfile from "./pages/MemberProfile";
import Payments from "./pages/Payments";
import Profile from "./pages/Profile";

// Less-used pages - lazy loaded
const MemberProfileEdit = lazy(() => import("./pages/MemberProfileEdit"));
const AdminManagement = lazy(() => import("./pages/AdminManagement"));
const GroupManagement = lazy(() => import("./pages/GroupManagement"));
const Finances = lazy(() => import("./pages/Finances"));
const Settings = lazy(() => import("./pages/Settings"));
const SpecialDuesManagement = lazy(() => import("./pages/SpecialDuesManagement"));
const Notifications = lazy(() => import("./pages/Notifications"));
const PaymentRequests = lazy(() => import("./pages/PaymentRequests"));
const Install = lazy(() => import("./pages/Install"));
const SamitiSetup = lazy(() => import("./pages/SamitiSetup"));
const SmsSettings = lazy(() => import("./pages/SmsSettings"));
const Reports = lazy(() => import("./pages/Reports"));
const MotherPanel = lazy(() => import("./pages/MotherPanel"));
const PromotionBanner = lazy(() => import("./pages/PromotionBanner"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000, // 2 মিনিট ক্যাশ — বারবার রিফেচ হবে না
      gcTime: 10 * 60 * 1000, // 10 মিনিট garbage collection
      retry: 2,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000),
      refetchOnWindowFocus: false,
    },
  },
});

// Route guard: only administrator can access
const AdministratorRoute = ({ children }: { children: React.ReactNode }) => {
  return isAdministrator() ? <>{children}</> : <Navigate to="/dashboard" replace />;
};

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Login />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/members" element={<Members />} />
              <Route path="/members/:id" element={<MemberProfile />} />
              <Route path="/members/:id/edit" element={<MemberProfileEdit />} />
              <Route path="/admin-management" element={<AdministratorRoute><AdminManagement /></AdministratorRoute>} />
              <Route path="/group-management" element={<AdministratorRoute><GroupManagement /></AdministratorRoute>} />
              <Route path="/payments" element={<Payments />} />
              <Route path="/finances" element={<Finances />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<AdministratorRoute><Settings /></AdministratorRoute>} />
              <Route path="/special-dues-management" element={<AdministratorRoute><SpecialDuesManagement /></AdministratorRoute>} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/payment-requests" element={<PaymentRequests />} />
              <Route path="/install" element={<Install />} />
              <Route path="/samiti-setup" element={<SamitiSetup />} />
              <Route path="/sms-settings" element={<AdministratorRoute><SmsSettings /></AdministratorRoute>} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/promotion-banner" element={<AdministratorRoute><PromotionBanner /></AdministratorRoute>} />
              <Route path="/mother-panel" element={<MotherPanel />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;

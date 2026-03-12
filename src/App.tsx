import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { isAdministrator } from "@/lib/auth";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Members from "./pages/Members";
import MemberProfile from "./pages/MemberProfile";
import MemberProfileEdit from "./pages/MemberProfileEdit";
import AdminManagement from "./pages/AdminManagement";
import GroupManagement from "./pages/GroupManagement";
import Payments from "./pages/Payments";
import Finances from "./pages/Finances";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import SpecialDuesManagement from "./pages/SpecialDuesManagement";
import Notifications from "./pages/Notifications";
import PaymentRequests from "./pages/PaymentRequests";
import Install from "./pages/Install";
import SamitiSetup from "./pages/SamitiSetup";
import SmsSettings from "./pages/SmsSettings";
import Reports from "./pages/Reports";
import MotherPanel from "./pages/MotherPanel";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

// Route guard: only administrator can access
const AdministratorRoute = ({ children }: { children: React.ReactNode }) => {
  return isAdministrator() ? <>{children}</> : <Navigate to="/dashboard" replace />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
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
          <Route path="/mother-panel" element={<MotherPanel />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

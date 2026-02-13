import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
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
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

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
          <Route path="/admin-management" element={<AdminManagement />} />
          <Route path="/group-management" element={<GroupManagement />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/finances" element={<Finances />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/special-dues-management" element={<SpecialDuesManagement />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

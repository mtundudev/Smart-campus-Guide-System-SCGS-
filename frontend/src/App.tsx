import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { LandingPage } from "@/pages/public/LandingPage";
import { NotFoundPage } from "@/pages/public/NotFoundPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "@/pages/auth/ResetPasswordPage";
import { VerifyEmailPage } from "@/pages/auth/VerifyEmailPage";
import { DashboardPage } from "@/pages/student/DashboardPage";
import { CampusesPage } from "@/pages/student/CampusesPage";
import { SearchPage } from "@/pages/student/SearchPage";
import { IndoorPage } from "@/pages/student/IndoorPage";
import { ProfilePage } from "@/pages/student/ProfilePage";
import { HelpPage } from "@/pages/student/HelpPage";
import { CampusAdminPage } from "@/pages/campus-admin/CampusAdminPage";
import { SuperAdminPage } from "@/pages/super-admin/SuperAdminPage";
import { LoadingState } from "@/components/ui/states";
import { ProtectedRoute } from "@/routes/ProtectedRoute";

// Leaflet is heavy; load the map route on demand.
const MapPage = lazy(() => import("@/pages/student/MapPage").then((m) => ({ default: m.MapPage })));

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      {/* Public app pages: search + map work without an account (PUBLIC locations only,
          enforced by the backend). Everything else stays protected. */}
      <Route element={<AppLayout />}>
        <Route path="/search" element={<SearchPage />} />
        <Route
          path="/map"
          element={
            <Suspense fallback={<LoadingState />}>
              <MapPage />
            </Suspense>
          }
        />
      </Route>
      {/* Pathless layout route: children keep their absolute paths (/campuses, /map, …). */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/campuses" element={<CampusesPage />} />
        <Route path="/indoor" element={<IndoorPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/campus-admin" element={<CampusAdminPage />} />
        <Route path="/super-admin" element={<SuperAdminPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

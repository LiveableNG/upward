import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ConfirmProvider } from './components/common'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import EmailComposer from './pages/EmailComposer'
import DropOffAnalysis from './pages/DropOffAnalysis'
import Settings from './pages/Settings'
import ABTestStats from './pages/ABTestStats'
import RentalOnboardingExperiment from './pages/RentalOnboardingExperiment'
import Logs from './pages/Logs'
import AppActivity from './pages/AppActivity'
import AppReleases from './pages/AppReleases'
import Feedback from './pages/Feedback'
import DevEmails from './pages/DevEmails'
import DevDocumentAi from './pages/DevDocumentAi'
import FairnessStories from './pages/FairnessStories'
import WaitlistCampaigns from './pages/WaitlistCampaigns'
import EmailLogs from './pages/EmailLogs'
import { EmailTrackingDashboard } from './pages/EmailTrackingDashboard'
import Announcements from './pages/Announcements'
import SupportTickets from './pages/SupportTickets'
import Verifications from './pages/Verifications'
import Webhooks from './pages/Webhooks'
import DemoBank from './pages/DemoBank'
import UserDetail from './pages/UserDetail'
import PmDetail from './pages/PmDetail'
import Companies from './pages/Companies'
import Layout from './components/Layout'
import OverridesPage from './pages/Overrides'
import AreaPriceGuide from './pages/AreaPriceGuide'
import BlogPosts from './pages/BlogPosts'
import InternalAccounts from './pages/InternalAccounts'
import InvitationTracker from './pages/InvitationTracker'
import WhatsappSequences from './pages/WhatsappSequences'
import EmailSequences from './pages/EmailSequences'
import { BulkImportQueue } from './pages/BulkImportQueue'
import { BulkImportDetail } from './pages/BulkImportDetail'
import Requests from './pages/Requests'
import UpwardUniversity from './pages/UpwardUniversity'
import ArmPortfolio from './pages/ArmPortfolio'
import InsuranceLedger from './pages/InsuranceLedger'
import Settlements from './pages/Settlements'
import CommerceWorkspace from './pages/CommerceWorkspace'
import AllianceWorkspace from './pages/AllianceWorkspace'
import TenantGoalsAnalytics from './pages/TenantGoalsAnalytics'

import ChangePassword from './components/ChangePassword'
import './App.css'
const isProd =
  import.meta.env.VITE_APP_ENV === 'production' || import.meta.env.MODE === 'production'
const showSandboxTools = import.meta.env.VITE_SHOW_SANDBOX_TOOLS === 'true' || !isProd

function AppRoutes() {
  const { auth, loading, logout, setAuth } = useAuth()

  React.useEffect(() => {
    if (auth?.user?.role === 'DEVELOPER') {
      document.body.dataset.theme = 'developer'
    } else {
      delete document.body.dataset.theme
    }
  }, [auth?.user?.role])

  if (loading) return null

  if (!auth) {
    return <Login />
  }

  return (
    <BrowserRouter>
      {auth.user.mustChangePassword && (
        <ChangePassword
          token={auth.token}
          onSuccess={(updatedUser) => setAuth({ ...auth, user: updatedUser })}
        />
      )}
      <Layout adminEmail={auth.user.email} adminRole={auth.user.role} onLogout={logout}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/dashboard"
            element={<Dashboard token={auth.token} adminRole={auth.user.role} />}
          />
          <Route
            path="/overrides"
            element={<OverridesPage token={auth.token} adminRole={auth.user.role} />}
          />
          <Route path="/metrics" element={<Navigate to="/dashboard" replace />} />
          <Route path="/users/:uuid" element={<UserDetail token={auth.token} />} />
          <Route path="/companies" element={<Companies token={auth.token} />} />
          <Route path="/pms/:uuid" element={<PmDetail token={auth.token} />} />
          <Route
            path="/emails"
            element={<EmailComposer token={auth.token} adminEmail={auth.user.email} />}
          />
          <Route path="/email-logs" element={<EmailLogs token={auth.token} />} />
          <Route path="/email-tracking" element={<EmailTrackingDashboard token={auth.token} />} />
          <Route path="/invitation-tracker" element={<InvitationTracker token={auth.token} />} />
          <Route path="/sessions" element={<Navigate to="/" replace />} />
          <Route path="/drop-off" element={<DropOffAnalysis token={auth.token} />} />
          <Route path="/ab-stats" element={<ABTestStats token={auth.token} />} />
          <Route
            path="/experiments/rental-onboarding"
            element={<RentalOnboardingExperiment token={auth.token} adminRole={auth.user.role} />}
          />
          <Route
            path="/stories"
            element={<FairnessStories token={auth.token} adminRole={auth.user.role} />}
          />
          <Route path="/campaigns" element={<WaitlistCampaigns token={auth.token} />} />
          <Route path="/announcements" element={<Announcements token={auth.token} />} />
          <Route path="/blog" element={<BlogPosts token={auth.token} />} />
          <Route path="/whatsapp-sequences" element={<WhatsappSequences token={auth.token} />} />
          <Route path="/email-sequences" element={<EmailSequences token={auth.token} />} />
          <Route path="/bulk-imports" element={<BulkImportQueue token={auth.token} />} />
          <Route path="/bulk-imports/:uuid" element={<BulkImportDetail token={auth.token} />} />
          <Route path="/app-activity" element={<AppActivity token={auth.token} />} />
          <Route path="/app-releases" element={<AppReleases token={auth.token} />} />

          <Route path="/area-price-guide" element={<AreaPriceGuide token={auth.token} />} />
          <Route
            path="/arm-portfolio"
            element={<ArmPortfolio token={auth.token} adminRole={auth.user?.role} />}
          />
          <Route
            path="/insurance-ledger"
            element={<InsuranceLedger token={auth.token} />}
          />
          <Route path="/settlements" element={<Settlements token={auth.token} adminRole={auth.user?.role} />} />
          <Route path="/support" element={<SupportTickets token={auth.token} />} />
          <Route path="/verifications" element={<Verifications token={auth.token} />} />
          <Route path="/requests" element={<Requests token={auth.token} />} />
          <Route path="/demo-requests" element={<Navigate to="/requests?tab=sales" replace />} />
          <Route path="/home-requests" element={<Navigate to="/requests?tab=home" replace />} />
          <Route
            path="/university-early-access"
            element={<UpwardUniversity token={auth.token} adminRole={auth.user.role} />}
          />

          {/* Dedicated Tenant Goals Setup Insights */}
          <Route path="/tenant-goals" element={<TenantGoalsAnalytics token={auth.token} />} />

          {/* Legacy Goal Management redirects */}
          <Route path="/goals" element={<Navigate to="/commerce/goals" replace />} />
          <Route path="/goals/offerings" element={<Navigate to="/commerce/offerings" replace />} />
          <Route path="/goals/vendors" element={<Navigate to="/commerce/vendors" replace />} />
          <Route path="/goals/analytics" element={<Navigate to="/tenant-goals" replace />} />

          {/* Dedicated Commerce & Lifestyle Workspace */}
          <Route path="/commerce" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/overview" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/goals" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/categories" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/offerings" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/vendors" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/orders" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/disputes" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/zones" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/commerce/market_lists" element={<CommerceWorkspace token={auth.token} adminRole={auth.user.role} />} />

          {/* Dedicated Upward Alliance Workspace */}
          <Route path="/alliance" element={<AllianceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/alliance/verifications" element={<AllianceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/alliance/companies" element={<AllianceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/alliance/partners" element={<AllianceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          <Route path="/alliance/qualifications" element={<AllianceWorkspace token={auth.token} adminRole={auth.user.role} />} />
          {showSandboxTools && (
            <Route path="/demo-bank" element={<DemoBank token={auth.token} />} />
          )}
          {(auth.user.role === 'SUPERADMIN' || auth.user.role === 'DEVELOPER') && (
            <>
              <Route
                path="/settings"
                element={<Settings token={auth.token} currentAdminId={auth.user.id} />}
              />
              <Route path="/logs" element={<Logs token={auth.token} />} />
              <Route path="/feedback" element={<Feedback token={auth.token} />} />
              {showSandboxTools && (
                <>
                  <Route path="/dev-emails" element={<DevEmails token={auth.token} />} />
                  <Route path="/dev-document-ai" element={<DevDocumentAi token={auth.token} />} />
                </>
              )}
              <Route path="/webhooks" element={<Webhooks token={auth.token} />} />
              <Route path="/internal-accounts" element={<InternalAccounts token={auth.token} />} />
              <Route
                path="/whatsapp-sequences"
                element={<WhatsappSequences token={auth.token} />}
              />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}

function App() {
  return (
    <AuthProvider>
      <ConfirmProvider>
        <AppRoutes />
      </ConfirmProvider>
    </AuthProvider>
  )
}

export default App

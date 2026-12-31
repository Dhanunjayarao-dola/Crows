import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { StudyTimerProvider } from './context/StudyTimerContext';
const PdfReaderPage = lazy(() => import('./pages/study/PdfReaderPage').then(m => ({ default:m.PdfReaderPage })));
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NAVIGATION_ITEMS } from './config/navigation';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { LoadingState } from './components/ui/Primitives';
import {
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  StudentOnboardingPage,
} from './pages/auth/AuthPages';
import { DiscoveryHomePage, StudentHomePage } from './pages/home/StudentHomePage';
import {
  AcademiesDiscoveryPage,
  AcademyDashboardPage,
  AcademyOnboardingPage,
  AcademyPublicProfilePage,
} from './pages/academies/AcademyPages';
import { AccountSettingsPage } from './pages/account/AccountSettingsPage';
import { FuturePhasePage } from './pages/common/FuturePhasePage';
import { LiveRoomsPage, LiveRoomPage, NewLiveRoom } from './pages/live/LiveRoomsPage';
import { AcademyWorkspace, AcademyReview, MyCourses } from './pages/academies/AcademyEcosystem';
const AcademyPdfPage = lazy(() => import('./pages/academies/AcademyPdfPage').then(m=>({default:m.AcademyPdfPage})));
import { HourlyPage, NewHourlyPage, HourlyDetailPage } from './pages/learning/HourlyPages';
import { MarketPage, MarketOfferPage, MarketLibraryPage, MarketSellerPage, MarketEarningsPage, MarketAdminPage, MarketBookingsPage } from './pages/marketplace/MarketPages';
const ClassroomPage = lazy(() => import('./pages/learning/ClassroomPage').then(m => ({ default:m.ClassroomPage })));
const InformationPage = lazy(() => import('./pages/common/InformationPage').then(m => ({ default:m.InformationPage })));

const PreparationAnalyticsPage = lazy(() => import('./pages/preparation/PreparationAnalyticsPage').then(m => ({ default: m.PreparationAnalyticsPage })));
const StudyWorkspacePage = lazy(() => import('./pages/study/StudyWorkspacePage').then(m => ({ default: m.StudyWorkspacePage })));
const BriefingPlayerPage = lazy(() => import('./pages/briefings/BriefingPlayerPage').then(m => ({ default: m.BriefingPlayerPage })));
const RevisionCollectionsPage = lazy(() => import('./pages/briefings/RevisionCollectionsPage').then(m => ({ default: m.RevisionCollectionsPage })));
const ModerationPage = lazy(() => import('./pages/briefings/CreatorBriefings').then(m => ({ default: m.ModerationPage })));
const MyPreparationPage = lazy(() => import('./pages/preparation/MyPreparationPage').then(m => ({ default: m.MyPreparationPage })));
const PreparationCalendarPage = lazy(() => import('./pages/preparation/PreparationCalendarPage').then(m => ({ default: m.PreparationCalendarPage })));
const CreatorAnalyticsPage = lazy(() => import('./pages/creator/CreatorPages').then(m => ({ default: m.CreatorAnalyticsPage })));
const CreatorOnboardingPage = lazy(() => import('./pages/creator/CreatorPages').then(m => ({ default: m.CreatorOnboardingPage })));
const CreatorPublicProfilePage = lazy(() => import('./pages/creator/CreatorPages').then(m => ({ default: m.CreatorPublicProfilePage })));
const CreatorSpacePage = lazy(() => import('./pages/creator/CreatorPages').then(m => ({ default: m.CreatorSpacePage })));
const CommunityPage = lazy(() => import('./pages/community/CommunityPages').then(m => ({ default: m.CommunityPage })));
const JobsPage = lazy(() => import('./pages/community/CommunityPages').then(m => ({ default: m.JobsPage })));
const SearchPage = lazy(() => import('./pages/community/CommunityPages').then(m => ({ default: m.SearchPage })));
const CommunityAdminPage = lazy(() => import('./pages/community/CommunityPages').then(m => ({ default: m.CommunityAdminPage })));
const AssessmentPage = lazy(() => import('./pages/learning/AssessmentPages').then(m => ({ default: m.AssessmentPage })));
const NewAssessmentPage = lazy(() => import('./pages/learning/AssessmentPages').then(m => ({ default: m.NewAssessmentPage })));
const AttemptPage = lazy(() => import('./pages/learning/AssessmentPages').then(m => ({ default: m.AttemptPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
});

function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, recoveryUserId, user } = useAuth();
  if (isLoading) return <LoadingState label="Restoring CROW session..." />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (recoveryUserId) return <Navigate to="/reset-password" replace />;
  return <div key={user.id + (user.membershipScope || '')} className="contents">{children}</div>;
}

function HomeRoute() {
  const { user, backendStatus } = useAuth();
  // Signup confirmation returns to the allowlisted root after session restoration.
  if (backendStatus.isLiveBackend && user?.onboardingCompleted === false) {
    return <Navigate to="/onboarding" replace />;
  }
  return <DiscoveryHomePage />;
}

function OnboardingRoute() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  return user?.onboardingCompleted && !params.has('edit') ? <Navigate to="/" replace /> : <StudentOnboardingPage />;
}

function CreatorRoute({ children }) {
  const { hasRole } = useAuth();
  return hasRole('individual_creator') ? children : <Navigate to="/creator/onboarding" replace />;
}

export function CrowRoutes() {
  const futureModules = NAVIGATION_ITEMS.filter((item) => !item.available);

  return (
    <Suspense fallback={<LoadingState label="Opening CROW workspace..." />}>
    <Routes>
      {/* Public Auth Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/information/:page" element={<InformationPage />} />

      {/* Authenticated App Shell */}
      <Route
        element={
          <ProtectedRoute>
            <StudyTimerProvider><AppShell /></StudyTimerProvider>
          </ProtectedRoute>
        }
      >
        <Route index element={<HomeRoute />} />
        <Route path="/onboarding" element={<OnboardingRoute />} />
        <Route path="/preparation" element={<MyPreparationPage />} />
        <Route path="/preparation/calendar" element={<PreparationCalendarPage />} />
        <Route path="/preparation/analytics" element={<PreparationAnalyticsPage />} />
        <Route path="/briefings/:id" element={<BriefingPlayerPage />} />
        <Route path="/briefings" element={<StudentHomePage />} />
        <Route path="/revision-collections" element={<RevisionCollectionsPage />} />
        <Route path="/briefing-moderation" element={<ModerationPage />} />
        <Route path="/study-rooms" element={<LiveRoomsPage />} />
        <Route path="/study-rooms/new" element={<NewLiveRoom />} />
        <Route path="/study-rooms/:id" element={<LiveRoomPage />} />
        <Route path="/hourly-learning" element={<HourlyPage />} />
        <Route path="/hourly-learning/new" element={<NewHourlyPage />} />
        <Route path="/hourly-learning/:id" element={<HourlyDetailPage />} />
        <Route path="/classrooms/:id" element={<Suspense fallback={<LoadingState label="Opening classroom..." />}><ClassroomPage /></Suspense>} />
        <Route path="/assessments" element={<AssessmentPage />} />
        <Route path="/assessments/new" element={<NewAssessmentPage />} />
        <Route path="/attempts/:id" element={<AttemptPage />} />
        <Route path="/study" element={<StudyWorkspacePage />} />
        <Route path="/library" element={<Navigate to="/study" replace />} />
        <Route path="/study/documents/:id" element={<Suspense fallback={<LoadingState label="Opening PDF reader..." />}><PdfReaderPage /></Suspense>} />
        <Route path="/resources" element={<MarketPage />} />
        <Route path="/market/offers/:id" element={<MarketOfferPage />} />
        <Route path="/market/library" element={<MarketLibraryPage />} />
        <Route path="/market/sell" element={<MarketSellerPage />} />
        <Route path="/market/earnings" element={<MarketEarningsPage />} />
        <Route path="/market/bookings" element={<MarketBookingsPage />} />
        <Route path="/market/admin" element={<MarketAdminPage />} />

        {/* Creator Space & Public Profiles */}
        <Route path="/creator" element={<CreatorRoute><CreatorSpacePage /></CreatorRoute>} />
        <Route path="/creator/onboarding" element={<CreatorOnboardingPage />} />
        <Route path="/creator/analytics" element={<CreatorRoute><CreatorAnalyticsPage /></CreatorRoute>} />
        <Route path="/creators/:handle" element={<CreatorPublicProfilePage />} />

        {/* CROW Academies & Academy Account Foundation */}
        <Route path="/academies" element={<AcademiesDiscoveryPage />} />
        <Route path="/academy-workspace/:id" element={<AcademyWorkspace />} />
        <Route path="/academy-materials/:course/:document" element={<Suspense fallback={<LoadingState label="Opening course PDF..." />}><AcademyPdfPage /></Suspense>} />
        <Route path="/my-courses" element={<MyCourses />} />
        <Route path="/academy-reviews" element={<AcademyReview />} />
        <Route path="/academies/onboarding" element={<AcademyOnboardingPage />} />
        <Route path="/academies/dashboard" element={<AcademyDashboardPage />} />
        <Route path="/academies/:slug" element={<AcademyPublicProfilePage />} />

        {/* Account Settings */}
        <Route path="/settings" element={<AccountSettingsPage />} />
        <Route path="/qa" element={<CommunityPage />} />
        <Route path="/jobs" element={<JobsPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/platform/moderation" element={<CommunityAdminPage />} />

        {/* Phase 2-6 Honest Navigation Destinations */}
        {futureModules.map((mod) => (
          <Route
            key={mod.id}
            path={mod.path}
            element={<FuturePhasePage moduleMeta={mod} />}
          />
        ))}
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <CrowRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

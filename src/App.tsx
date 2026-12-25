import React, { Suspense, lazy } from 'react';
import { MotionConfig } from 'framer-motion';
import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { AppProvider, useApp } from './context/AppContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { CookieNotice } from './components/common/CookieNotice';
import { ConfigErrorScreen } from './components/common/ConfigErrorScreen';
import { Loading } from './components/common/LoadStates';
import { env } from './lib/env';

// Public pages
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const CreateWorkFlow = lazy(() => import('./pages/create-work/CreateWorkFlow').then((m) => ({ default: m.CreateWorkFlow })));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })));
const ServicesPage = lazy(() => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const PrivacyPolicyPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsOfServicePage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.TermsOfServicePage })));
const RefundPolicyPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.RefundPolicyPage })));

// Authenticated app pages
const CompleteProfileSection = lazy(() =>
  import('./components/auth/CompleteProfileSection').then((m) => ({ default: m.CompleteProfileSection })),
);
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const RequestSubmittedPage = lazy(() => import('./pages/RequestSubmittedPage').then((m) => ({ default: m.RequestSubmittedPage })));
const ProjectDetailPage = lazy(() => import('./pages/project-detail/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })));
const EditTaskPage = lazy(() => import('./pages/project-detail/EditTaskPage').then((m) => ({ default: m.EditTaskPage })));
const CreditsPage = lazy(() => import('./pages/CreditsPage').then((m) => ({ default: m.CreditsPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const ProfileSettingsPage = lazy(() => import('./pages/ProfileSettingsPage').then((m) => ({ default: m.ProfileSettingsPage })));
const SupportDisputesPage = lazy(() => import('./pages/SupportDisputesPage').then((m) => ({ default: m.SupportDisputesPage })));

const withPageSuspense = (node: React.ReactNode) => (
  <Suspense
    fallback={
      <div className="min-h-[40vh] w-full py-4 sm:py-6">
        <Loading label="Loading..." variant="page" />
      </div>
    }
  >
    {node}
  </Suspense>
);

/** Replaces the current URL with another in-app path. */
const RedirectTo: React.FC<{ path: string }> = ({ path }) => {
  React.useEffect(() => {
    window.history.replaceState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [path]);
  return null;
};

const PROTECTED_PATHS = new Set([
  '/dashboard',
  '/tasks',
  '/work',
  '/submitted',
  '/credits',
  '/notifications',
  '/settings',
  '/support',
]);

const AppRouter: React.FC = () => {
  const { currentRoute, navigate } = useNavigation();
  const { authStatus, isLoggedIn, pendingSignup } = useApp();
  // Verified email, profile not complete yet: only the dashboard's profile section is usable.
  const profilePending = !isLoggedIn && pendingSignup !== null;

  // Redirect unauthenticated access on protected routes to /login?next=... preserving intended destination (PRD 18.7)
  React.useEffect(() => {
    if (authStatus === 'signed_out' && !profilePending && PROTECTED_PATHS.has(currentRoute.path)) {
      const intended = window.location.pathname + window.location.search;
      navigate(`/login?next=${encodeURIComponent(intended)}`);
    }
  }, [authStatus, profilePending, currentRoute.path, navigate]);

  // Which layout the task form uses, decided once per visit to it: signed-in clients get the
  // dashboard shell, everyone else the public site. Frozen so signing in mid-flow keeps the form.
  const onCreate = currentRoute.path === '/create' || currentRoute.path === '/work/new';
  const [createLayout, setCreateLayout] = React.useState<'app' | 'public' | null>(null);
  const wantedLayout = !onCreate
    ? null
    : authStatus === 'checking'
      ? createLayout
      : (createLayout ?? (isLoggedIn ? 'app' : 'public'));
  if (wantedLayout !== createLayout) setCreateLayout(wantedLayout);

  // Public routes render immediately without waiting on session checks
  switch (currentRoute.path) {
    case '/':
    case '/landing':
      return <LandingPage />;
    case '/login':
    case '/auth':
      return withPageSuspense(<LoginPage />);
    case '/how-it-works':
      return withPageSuspense(<HowItWorksPage />);
    case '/services':
      return withPageSuspense(<ServicesPage />);
    case '/contact':
      return withPageSuspense(<ContactPage />);
    case '/privacy-policy':
      return withPageSuspense(<PrivacyPolicyPage />);
    case '/terms-of-service':
      return withPageSuspense(<TermsOfServicePage />);
    case '/refund-policy':
      return withPageSuspense(<RefundPolicyPage />);
    case '/404':
      return <NotFoundPage />;
    case '/create':
    case '/work/new':
      // Posting work is locked until the profile is complete.
      if (profilePending) return <RedirectTo path="/dashboard" />;
      if (createLayout === null) {
        return (
          <div className="min-h-screen max-w-6xl mx-auto px-6 py-16">
            <Loading label="Loading..." variant="page" />
          </div>
        );
      }
      if (createLayout === 'app') {
        return (
          <AppLayout>
            <ErrorBoundary resetKey={currentRoute.path}>{withPageSuspense(<CreateWorkFlow inApp />)}</ErrorBoundary>
          </AppLayout>
        );
      }
      // Public visitors keep the site header. Signing in mid-flow must not remount the flow (AXN-04).
      return <ErrorBoundary resetKey={currentRoute.path}>{withPageSuspense(<CreateWorkFlow />)}</ErrorBoundary>;
    default:
      break;
  }

  if (!PROTECTED_PATHS.has(currentRoute.path)) {
    return <NotFoundPage />;
  }

  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen max-w-6xl mx-auto px-6 py-16">
        <Loading label="Loading your account..." variant="page" />
      </div>
    );
  }

  if (profilePending && pendingSignup) {
    // Every other section is locked: any protected path lands on the dashboard's profile section.
    if (currentRoute.path !== '/dashboard') return <RedirectTo path="/dashboard" />;
    return (
      <AppLayout>
        <ErrorBoundary resetKey="complete-profile">
          {withPageSuspense(<CompleteProfileSection pending={pendingSignup} />)}
        </ErrorBoundary>
      </AppLayout>
    );
  }

  if (!isLoggedIn) {
    return withPageSuspense(<LoginPage />);
  }

  const renderCurrentPage = () => {
    switch (currentRoute.path) {
      case '/dashboard':
        return <DashboardPage />;
      case '/tasks':
        return <TasksPage />;
      case '/work':
        if (currentRoute.params.projectId) {
          if (currentRoute.params.tab === 'edit') return <EditTaskPage />;
          return <ProjectDetailPage />;
        }
        // The full task list lives on /tasks; the dashboard is the overview.
        return <RedirectTo path="/tasks" />;
      case '/submitted':
        return <RequestSubmittedPage />;
      case '/credits':
        return <CreditsPage />;
      case '/notifications':
        return <NotificationsPage />;
      case '/settings':
        return <ProfileSettingsPage />;
      case '/support':
        return <SupportDisputesPage />;
      default:
        return <NotFoundPage />;
    }
  };

  return (
    <AppLayout>
      <ErrorBoundary resetKey={currentRoute.path}>{withPageSuspense(renderCurrentPage())}</ErrorBoundary>
    </AppLayout>
  );
};

export default function App() {
  if (env.configError) {
    return (
      <ThemeProvider>
        <ConfigErrorScreen message={env.configError} />
      </ThemeProvider>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <NavigationProvider>
          <AppProvider>
            <ErrorBoundary>
              <AppRouter />
              <CookieNotice />
            </ErrorBoundary>
          </AppProvider>
        </NavigationProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

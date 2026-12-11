import React from 'react';
import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { AppProvider, useApp } from './context/AppContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/common/ErrorBoundary';

// Pages
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MyWorkPage } from './pages/MyWorkPage';
import { CreateWorkFlow } from './pages/create-work/CreateWorkFlow';
import { RequestSubmittedPage } from './pages/RequestSubmittedPage';
import { ProjectDetailPage } from './pages/project-detail/ProjectDetailPage';
import { CentralMessagesPage } from './pages/CentralMessagesPage';
import { CentralPaymentsPage } from './pages/CentralPaymentsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { SupportDisputesPage } from './pages/SupportDisputesPage';
import { CalendarPage } from './pages/CalendarPage';

const PROTECTED_PATHS = new Set([
  '/dashboard', '/work', '/calendar', '/create', '/submitted', '/messages',
  '/payments', '/notifications', '/settings', '/support',
]);

const AppRouter: React.FC = () => {
  const { currentRoute } = useNavigation();
  const { authStatus, isLoggedIn } = useApp();

  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500 dark:text-zinc-400" role="status">
        Loading your account...
      </div>
    );
  }

  if (currentRoute.path === '/login' || currentRoute.path === '/auth') {
    return <LoginPage />;
  }

  if (currentRoute.path === '/landing' || currentRoute.path === '/') {
    return <LandingPage />;
  }

  // Signed out on an app page: sign in, then come back here.
  if (!isLoggedIn) {
    return PROTECTED_PATHS.has(currentRoute.path) ? <LoginPage /> : <LandingPage />;
  }

  const renderCurrentPage = () => {
    switch (currentRoute.path) {
      case '/dashboard':
        return <DashboardPage />;

      case '/work':
        if (currentRoute.params.projectId) {
          return <ProjectDetailPage />;
        }
        return <MyWorkPage />;

      case '/calendar':
        return <CalendarPage />;

      case '/create':
      case '/work/new':
        // A new key per draft (or none) so switching between them starts a fresh form.
        return <CreateWorkFlow key={currentRoute.query.draft ?? 'new'} />;

      case '/submitted':
        return <RequestSubmittedPage />;

      case '/messages':
        return <CentralMessagesPage />;

      case '/payments':
        return <CentralPaymentsPage />;

      case '/notifications':
        return <NotificationsPage />;

      case '/settings':
        return <ProfileSettingsPage />;

      case '/support':
        return <SupportDisputesPage />;

      default:
        return <DashboardPage />;
    }
  };

  return (
    <AppLayout>
      <ErrorBoundary resetKey={currentRoute.path}>{renderCurrentPage()}</ErrorBoundary>
    </AppLayout>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <NavigationProvider>
        <AppProvider>
          <ErrorBoundary>
            <AppRouter />
          </ErrorBoundary>
        </AppProvider>
      </NavigationProvider>
    </ThemeProvider>
  );
}


import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import AuthModal from './components/AuthModal';
import LandingPage from './components/LandingPage';
import ChatView from './components/ChatView';
import DocumentLibrary from './components/DocumentLibrary';
import EvalDashboard from './components/EvalDashboard';
import AdminPanel from './components/AdminPanel';
import PageInspectorModal from './components/PageInspectorModal';
import ProfileOnboardingModal from './components/ProfileOnboardingModal';
import SplashScreen from './components/SplashScreen';

export default function App() {
  const { isAuthenticated, user, isAdmin, loading } = useAuth();
  const [pathname, setPathname] = useState(() => window.location.pathname || '/');
  const [search, setSearch] = useState(() => window.location.search || '');
  const [activeTab, setActiveTab] = useState('qa');
  const [inspectedCitation, setInspectedCitation] = useState(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  const navigate = useCallback((to, { replace = false } = {}) => {
    const target = to || '/';
    const parsed = new URL(target, window.location.origin);
    const nextPath = parsed.pathname || '/';
    const nextSearch = parsed.search || '';
    const fullTarget = `${nextPath}${nextSearch}`;

    if (`${window.location.pathname}${window.location.search}` !== fullTarget) {
      if (replace) {
        window.history.replaceState({}, '', fullTarget);
      } else {
        window.history.pushState({}, '', fullTarget);
      }
    }
    setPathname(nextPath);
    setSearch(nextSearch);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname || '/');
      setSearch(window.location.search || '');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Redirect authenticated users off /login into /app, and unauthenticated users off workspace routes to /login
  useEffect(() => {
    if (loading) return;
    if (pathname === '/login' && isAuthenticated) {
      navigate('/app', { replace: true });
    } else if (pathname !== '/' && pathname !== '/login' && !isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [loading, pathname, isAuthenticated, navigate]);

  // Public Landing Page at /
  if (pathname === '/') {
    return <LandingPage onNavigate={navigate} />;
  }

  if (loading) {
    return <SplashScreen />;
  }

  const loginMode = new URLSearchParams(search).get('mode') === 'signup' ? 'signup' : 'login';

  if (pathname === '/login' || !isAuthenticated) {
    return <AuthModal onBackHome={() => navigate('/')} initialMode={loginMode} />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onGoHome={() => navigate('/')}
      />

      {/* Main Tab Content */}
      <main className="flex-1 min-w-0">
        {activeTab === 'qa' && (
          <ChatView
            onInspectCitation={setInspectedCitation}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
          />
        )}
        {activeTab === 'docs' && <DocumentLibrary />}
        {activeTab === 'eval' && <EvalDashboard />}
        {activeTab === 'admin' && isAdmin && <AdminPanel />}
      </main>

      {/* Source Page Inspector Modal */}
      {inspectedCitation && (
        <PageInspectorModal
          citation={inspectedCitation}
          onClose={() => setInspectedCitation(null)}
        />
      )}

      {/* Post-Signup Profile Onboarding Popup */}
      <ProfileOnboardingModal
        isOpen={Boolean(isAuthenticated && user && user.profileCompleted === false && !onboardingDismissed)}
        onDismiss={() => setOnboardingDismissed(true)}
      />
    </div>
  );
}

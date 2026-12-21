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
import { Loader2 } from 'lucide-react';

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
    } else if (pathname === '/admin' && isAuthenticated) {
      if (isAdmin) {
        setActiveTab('admin');
      } else {
        navigate('/app', { replace: true });
      }
    }
  }, [loading, pathname, isAuthenticated, isAdmin, navigate]);

  const handleTabChange = useCallback(
    (tab) => {
      setActiveTab(tab);
      if (tab === 'admin') {
        navigate('/admin');
      } else if (pathname === '/admin') {
        navigate('/app');
      }
    },
    [navigate, pathname]
  );

  // Public Landing Page at /
  if (pathname === '/') {
    return <LandingPage onNavigate={navigate} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090D16] flex flex-col items-center justify-center gap-3 text-[#334155] dark:text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-[#4285F4]" />
        <span className="text-xs font-mono">Initializing Second Brain...</span>
      </div>
    );
  }

  const loginMode = new URLSearchParams(search).get('mode') === 'signup' ? 'signup' : 'login';

  if (pathname === '/login' || !isAuthenticated) {
    return <AuthModal onBackHome={() => navigate('/')} initialMode={loginMode} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onGoHome={() => navigate('/')}
      />

      {/* Main Tab Content */}
      <main className="flex-1">
        {activeTab === 'qa' && <ChatView onInspectCitation={setInspectedCitation} />}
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

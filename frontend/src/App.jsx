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
import { Loader2 } from 'lucide-react';

export default function App() {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const [pathname, setPathname] = useState(() => window.location.pathname || '/');
  const [activeTab, setActiveTab] = useState('qa');
  const [inspectedCitation, setInspectedCitation] = useState(null);

  const navigate = useCallback((to, { replace = false } = {}) => {
    const target = to || '/';
    if (window.location.pathname !== target) {
      if (replace) {
        window.history.replaceState({}, '', target);
      } else {
        window.history.pushState({}, '', target);
      }
    }
    setPathname(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname || '/');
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
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <span className="text-xs">Initializing Offline Second Brain...</span>
      </div>
    );
  }

  if (pathname === '/login' || !isAuthenticated) {
    return <AuthModal onBackHome={() => navigate('/')} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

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
    </div>
  );
}

import { useState, useEffect } from 'react';
import { ThemeProvider } from './contexts/ThemeContext';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Features from './components/Features';
import Pricing from './components/Pricing';
import Testimonials from './components/Testimonials';
import FAQ from './components/FAQ';
import CTA from './components/CTA';
import Footer from './components/Footer';
import BackToTop from './components/BackToTop';
import AuthModal from './components/AuthModal';
import CustomerDashboard from './components/CustomerDashboard';
import {
  getStoredUser,
  isAuthenticated,
  getCustomerProfile,
  logoutCustomer,
} from './services/api';

function App() {
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());
  const [currentTenants, setCurrentTenants] = useState([]);
  const [currentView, setCurrentView] = useState(() => {
    return window.location.hash === '#dashboard' && isAuthenticated() ? 'dashboard' : 'landing';
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'

  // Hydrate user profile & tenants from backend if token exists
  useEffect(() => {
    if (isAuthenticated()) {
      getCustomerProfile()
        .then((data) => {
          if (data?.user) {
            setCurrentUser(data.user);
            setCurrentTenants(data.tenants || []);
          }
        })
        .catch(() => {
          setCurrentUser(null);
          setCurrentTenants([]);
          setCurrentView('landing');
        });
    }

    const handleUnauthorized = () => {
      setCurrentUser(null);
      setCurrentTenants([]);
      setCurrentView('landing');
    };

    window.addEventListener('zyuu:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('zyuu:unauthorized', handleUnauthorized);
  }, []);

  // Listen to hash changes for direct deep linking
  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === '#dashboard') {
        if (isAuthenticated()) {
          setCurrentView('dashboard');
        } else {
          setAuthMode('login');
          setAuthModalOpen(true);
        }
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleOpenAuth = (mode = 'login') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (user, tenants) => {
    setCurrentUser(user);
    if (tenants) setCurrentTenants(tenants);
    setCurrentView('dashboard');
    window.location.hash = 'dashboard';
  };

  const handleLogout = async () => {
    await logoutCustomer();
    setCurrentUser(null);
    setCurrentTenants([]);
    setCurrentView('landing');
    if (window.location.hash === '#dashboard') {
      window.history.pushState(null, '', window.location.pathname);
    }
  };

  const handleOpenDashboard = () => {
    if (currentUser) {
      setCurrentView('dashboard');
      window.location.hash = 'dashboard';
    } else {
      handleOpenAuth('login');
    }
  };

  const handleBackToLanding = () => {
    setCurrentView('landing');
    if (window.location.hash === '#dashboard') {
      window.history.pushState(null, '', window.location.pathname);
    }
  };

  return (
    <ThemeProvider>
      <div className="app">
        {currentView === 'dashboard' && currentUser ? (
          <CustomerDashboard
            user={currentUser}
            initialTenants={currentTenants}
            onBackToLanding={handleBackToLanding}
            onLogout={handleLogout}
          />
        ) : (
          <>
            <Navbar
              user={currentUser}
              onOpenAuth={handleOpenAuth}
              onOpenDashboard={handleOpenDashboard}
              onLogout={handleLogout}
            />
            <main>
              <Hero onCobaGratis={() => (currentUser ? handleOpenDashboard() : handleOpenAuth('register'))} />
              <Features />
              <Pricing />
              <Testimonials />
              <FAQ />
              <CTA onCobaGratis={() => (currentUser ? handleOpenDashboard() : handleOpenAuth('register'))} />
            </main>
            <Footer />
            <BackToTop />
          </>
        )}

        <AuthModal
          key={`${authMode}-${authModalOpen}`}
          isOpen={authModalOpen}
          initialMode={authMode}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={handleAuthSuccess}
        />
      </div>
    </ThemeProvider>
  );
}

export default App;

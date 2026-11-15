import React from 'react';
import { ArrowLeft } from 'lucide-react';
import loginBg from '../../assets/login_bg.png';
import logoMKA from '../../assets/logo_MKA.png';

export function AuthLayout({ children, onNavigate }) {
  const handleNavHome = () => {
    if (typeof onNavigate === 'function') {
      onNavigate('/');
    } else {
      window.location.href = '/';
    }
  };

  return (
    <div className="auth-layout">
      {/* Background Artwork Layer with natural contrast & depth */}
      <div
        className="auth-bg-artwork"
        style={{ backgroundImage: `url(${loginBg})` }}
        aria-hidden="true"
      />

      {/* Subtle depth gradient overlay for warm beige aesthetic & card elevation */}
      <div className="auth-bg-gradient" aria-hidden="true" />

      {/* Top Navbar */}
      <header className="auth-header">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={handleNavHome}
          className="auth-brand-btn"
          title="Go to AwajManki Home"
        >
          <img
            src={logoMKA}
            alt="AwajManki Logo"
            className="auth-brand-logo"
          />
          <span className="auth-brand-title">
            AwajManki
          </span>
        </button>

        {/* Home Navigation Button */}
        <button
          type="button"
          onClick={handleNavHome}
          className="auth-home-btn"
        >
          <ArrowLeft size={15} />
          Home
        </button>
      </header>

      {/* Main Content Area */}
      <main className="auth-main-container">
        {/* RIGHT SIDE: Elevated Card Box with crisp separation */}
        <div className="auth-card">
          {children}
        </div>
      </main>
    </div>
  );
}

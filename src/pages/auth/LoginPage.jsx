import React, { useState } from 'react';
import { AuthLayout } from '../../components/layout/AuthLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { loginSchema } from '../../utils/validationSchemas.js';
import { LogIn, Mail, Lock, Eye, EyeOff, AlertCircle, Smartphone } from 'lucide-react';

export function LoginPage({ onNavigate }) {
  const { login } = useAuth();
  const { addToast } = useToast();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrors({});

    // Zod validation
    const result = loginSchema.safeParse({ identifier: identifier.trim(), email: identifier.trim(), password });
    if (!result.success) {
      const errMap = {};
      result.error.errors.forEach((err) => {
        if (err.path[0]) errMap[err.path[0]] = err.message;
      });
      setErrors(errMap);
      return;
    }

    setSubmitting(true);
    try {
      const res = await login(identifier.trim(), password);
      if (res?.user?.role === 'ADMIN') {
        onNavigate('/admin/dashboard');
        return;
      }
      if (res && res.hasProfile === false) {
        addToast('Please complete your profile setup.', 'info');
        onNavigate('/profile-setup');
      } else {
        onNavigate('/home');
      }
    } catch (err) {
      console.error(err);
      if (err?.status === 404 || err?.message?.toLowerCase().includes('account not found') || err?.message?.toLowerCase().includes('not found')) {
        addToast('Account not found. Please check your email or mobile number.', 'error');
        setErrors({ identifier: 'Account not found. No account is registered with this email or mobile number.' });
      } else if (err?.errors && typeof err.errors === 'object') {
        setErrors(err.errors);
      } else {
        addToast(err?.message || 'Invalid credentials.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isMobileInput = identifier.trim().length > 0 && /^(?:\+?\d|[\d\s\-])+$/.test(identifier.trim()) && !identifier.includes('@');

  return (
    <AuthLayout onNavigate={onNavigate}>
      <form onSubmit={handleLogin} className="auth-form">

        {/* Header */}
        <div>
          <h2 className="auth-title">
            Welcome Back
          </h2>
          <p className="auth-subtitle">
            Sign in to your account using your registered email or mobile number.
          </p>
        </div>

        {/* Email or Mobile Field */}
        <div className="auth-field-group">
          <label htmlFor="auth-identifier" className="auth-label">
            Email Address or Mobile Number *
          </label>
          <div className="auth-input-wrapper">
            <div className="auth-input-icon">
              {isMobileInput ? <Smartphone size={16} /> : <Mail size={16} />}
            </div>
            <input
              id="auth-identifier"
              type="text"
              value={identifier}
              onChange={(e) => { setIdentifier(e.target.value); setErrors((p) => ({ ...p, identifier: null, email: null })); }}
              placeholder="Enter registered mail or mobile"
              required
              className={`auth-input ${(errors.identifier || errors.email) ? 'has-error' : ''}`}
            />
          </div>
          {(errors.identifier || errors.email) && (
            <span className="auth-error-message">
              <AlertCircle size={14} /> {errors.identifier || errors.email}
            </span>
          )}
        </div>

        {/* Password Field */}
        <div className="auth-field-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label htmlFor="auth-password" className="auth-label">
              Password *
            </label>
            <button
              type="button"
              onClick={() => onNavigate('/forgot-password')}
              className="auth-link"
            >
              Forgot Password?
            </button>
          </div>
          <div className="auth-input-wrapper">
            <div className="auth-input-icon">
              <Lock size={16} />
            </div>
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErrors((p) => ({ ...p, password: null })); }}
              placeholder="Enter password"
              required
              className={`auth-input ${errors.password ? 'has-error' : ''}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="auth-toggle-password-btn"
              title={showPassword ? 'Hide Password' : 'Show Password'}
              aria-label={showPassword ? 'Hide Password' : 'Show Password'}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.password && (
            <span className="auth-error-message">
              <AlertCircle size={14} /> {errors.password}
            </span>
          )}
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="auth-btn-primary"
        >
          <LogIn size={17} />
          {submitting ? 'Signing In...' : 'Sign In'}
        </button>

        {/* Footer link */}
        <p className="auth-footer-text">
          Don't have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="auth-link"
          >
            Create Anonymous Account
          </button>
        </p>

      </form>
    </AuthLayout>
  );
}

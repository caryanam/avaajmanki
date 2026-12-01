import { apiClient, clearStoredAuth } from './apiClient.js';
import { apiProfileService } from './apiProfileService.js';
import { mockAuthService } from './mockAuthService.js';
import { IS_MOCK_ENABLED, isMockAuthToken } from '../config/env.js';

const isNetworkFailure = (err) =>
  Boolean(
    err &&
      (err.isNetworkError ||
        err.code === 'ECONNABORTED' ||
        err.message?.includes('timeout') ||
        err.message?.includes('Network Error') ||
        err.message?.includes('Failed to fetch') ||
        !err.response)
  );

const buildUnavailableError = (message, err) => {
  const error = new Error(message);
  if (err?.status) error.status = err.status;
  if (err?.code) error.code = err.code;
  if (err?.isNetworkError) error.isNetworkError = true;
  return error;
};

export const authService = {
  // POST /api/auth/login { identifier, password } → returns user data plus token
  async login(identifier, password, options = {}) {
    const cleanIdentifier = (identifier || '').trim();
    const explicitDisableMock = options?.allowMockFallback === false;
    const canUseMockFallback = IS_MOCK_ENABLED && !explicitDisableMock;

    try {
      const response = await apiClient.post('/api/auth/login', {
        identifier: cleanIdentifier,
        email: cleanIdentifier,
        password,
      });
      const res = response.data;

      if (res && res.success && res.data?.token) {
        localStorage.setItem('auth_token', res.data.token);
        localStorage.setItem('auth_user', JSON.stringify(res.data));

        // For regular users, check profile via GET /api/profile/me (using token)
        let hasProfile = res.data.role === 'ADMIN';
        if (res.data.role !== 'ADMIN') {
          try {
            const profileRes = await apiProfileService.getMyProfile();
            if (profileRes && profileRes.success && profileRes.data) {
              hasProfile = true;
              localStorage.setItem(`user_profile_${res.data.id || res.data.userId}`, JSON.stringify(profileRes.data));
              localStorage.setItem('user_profile', JSON.stringify(profileRes.data));
            }
          } catch (profileErr) {
            if (profileErr.status === 404 || profileErr.response?.status === 404) {
              hasProfile = false;
            }
          }
        }

        const resolvedId = res.data.userId || res.data.id;
        const user = {
          id: resolvedId,
          userId: resolvedId,
          fullName: res.data.fullName,
          email: res.data.email,
          mobileNumber: res.data.mobileNumber,
          role: res.data.role,
          token: res.data.token,
          hasProfile,
        };
        if (IS_MOCK_ENABLED) {
          mockAuthService.setCurrentUser(user);
        }
        return { user, hasProfile };
      }
      throw new Error(res?.message || 'Login failed');
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      if (isNetworkFailure(err)) {
        if (!canUseMockFallback) {
          if (explicitDisableMock) {
            throw buildUnavailableError('Admin authentication requires the backend server. Please try again when it is available.', err);
          }
          throw buildUnavailableError('Unable to reach the authentication server. Please check your connection and try again.', err);
        }
        console.warn('Backend server offline or timed out. Falling back to mock auth.');
        const mockUser = mockAuthService.login(cleanIdentifier, password);
        return { user: mockUser, hasProfile: true };
      }
      throw err;
    }
  },

  // POST /api/auth/register { fullName, email, mobileNumber, password }
  async register(userData) {
    try {
      const payload = {
        fullName: userData.fullName,
        email: userData.email,
        mobileNumber: userData.mobileNumber || userData.mobile,
        password: userData.password,
      };

      const response = await apiClient.post('/api/auth/register', payload);
      const res = response.data;

      if (res && res.success) {
        return res;
      }
      throw new Error(res?.message || 'Registration failed');
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        console.warn('Backend offline. Falling back to mock registration.');
        return { success: true, message: 'Mock registration successful. Please verify email/OTP.' };
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to complete registration. Please try again.', err);
      }
      throw err;
    }
  },

  // POST /api/auth/forgot-password { identifier }
  async forgotPassword(identifier) {
    try {
      const response = await apiClient.post('/api/auth/forgot-password', { identifier });
      const res = response.data;
      if (res && res.success !== false) {
        return res;
      }
      throw new Error(res?.message || 'Failed to send recovery OTP.');
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        return mockAuthService.forgotPassword(identifier);
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to send recovery OTP. Please try again.', err);
      }
      throw err;
    }
  },

  // POST /api/auth/verify-forgot-password-otp { identifier, otp }
  async verifyForgotPasswordOtp(identifier, otp) {
    try {
      const response = await apiClient.post('/api/auth/verify-forgot-password-otp', { identifier, otp });
      const res = response.data;
      if (res && res.success !== false) {
        return res;
      }
      throw new Error(res?.message || 'Invalid or expired OTP code.');
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        return mockAuthService.verifyForgotPasswordOtp(identifier, otp);
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to verify OTP. Please try again.', err);
      }
      throw err;
    }
  },

  // POST /api/auth/reset-password { identifier, otp, newPassword }
  async resetPassword(identifier, otp, newPassword) {
    try {
      const response = await apiClient.post('/api/auth/reset-password', { identifier, otp, newPassword });
      const res = response.data;
      if (res && res.success !== false) {
        return res;
      }
      throw new Error(res?.message || 'Password reset failed.');
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        return mockAuthService.resetPassword(identifier, otp, newPassword);
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to reset password. Please try again.', err);
      }
      throw err;
    }
  },

  // POST /api/auth/delete-account { email, password }
  async deleteAccount(email, password) {
    try {
      const response = await apiClient.post('/api/auth/delete-account', { email, password });
      return response.data;
    } catch (err) {
      const payload = err.response?.data;
      if (payload) throw new Error(payload.message || 'Unable to delete account.');
      throw new Error('Unable to reach the server. Please try again.');
    }
  },

  // POST /api/auth/verify-email { email, otp }
  async verifyEmail(email, otp) {
    try {
      const response = await apiClient.post('/api/auth/verify-email', { email, otp });
      const res = response.data;
      if (res && res.success !== false) {
        return res;
      }
      throw new Error(res?.message || 'Email verification failed.');
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        return { success: true, message: 'Mock email verification successful.' };
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to verify email OTP. Please try again.', err);
      }
      throw err;
    }
  },

  // POST /api/auth/resend-email-otp { email }
  async resendEmailOtp(email) {
    try {
      const response = await apiClient.post('/api/auth/resend-email-otp', { email });
      const res = response.data;
      if (res && res.success !== false) {
        return res;
      }
      throw new Error(res?.message || 'Failed to resend verification OTP.');
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        return { success: true, message: 'Verification OTP resent.' };
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to resend verification OTP. Please try again.', err);
      }
      throw err;
    }
  },

  async resendVerification(email) {
    return this.resendEmailOtp(email);
  },

  // POST /api/auth/verify-mobile { mobileNumber, otp }
  async verifyMobile(mobileNumber, otp) {
    try {
      const response = await apiClient.post('/api/auth/verify-mobile', { mobileNumber, otp });
      const res = response.data;
      if (res && res.success !== false) {
        return res;
      }
      throw new Error(res?.message || 'Mobile verification failed.');
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        return { success: true, message: 'Mock mobile verification successful.' };
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to verify mobile OTP. Please try again.', err);
      }
      throw err;
    }
  },

  // POST /api/auth/resend-mobile-otp { mobileNumber }
  async resendMobileOtp(mobileNumber) {
    try {
      const response = await apiClient.post('/api/auth/resend-mobile-otp', { mobileNumber });
      const res = response.data;
      if (res && res.success !== false) {
        return res;
      }
      throw new Error(res?.message || 'Failed to resend mobile OTP.');
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && isNetworkFailure(err)) {
        return { success: true, message: 'Mobile OTP resent.' };
      }
      if (isNetworkFailure(err)) {
        throw buildUnavailableError('Unable to reach the server to resend mobile OTP. Please try again.', err);
      }
      throw err;
    }
  },

  getCurrentUser() {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!IS_MOCK_ENABLED && isMockAuthToken(token)) {
      clearStoredAuth();
      return null;
    }

    const userStr = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_user') : null;
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        if (!IS_MOCK_ENABLED && isMockAuthToken(u?.token)) {
          clearStoredAuth();
          return null;
        }
        let profile = null;
        const profileStr = localStorage.getItem('user_profile');
        if (profileStr) {
          try { profile = JSON.parse(profileStr); } catch (e) {}
        }
        const resolvedId = u.id || u.userId || profile?.userId || profile?.id;
        if (resolvedId && !profile) {
          const stored = localStorage.getItem(`user_profile_${resolvedId}`);
          if (stored) try { profile = JSON.parse(stored); } catch (e) {}
        }
        const uname = u.username || profile?.username;
        const formattedUsername = uname ? (uname.startsWith('@') ? uname : `@${uname}`) : undefined;
        return {
          ...u,
          id: resolvedId,
          userId: resolvedId,
          ...(formattedUsername ? { username: formattedUsername } : {}),
          avatarInitials: u.avatarInitials || (u.fullName || uname || 'AN').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
        };
      } catch (e) { /* fallback */ }
    }
    return IS_MOCK_ENABLED ? mockAuthService.getCurrentUser() : null;
  },

  logout() {
    const userStr = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_user') : null;
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        if (u?.id) localStorage.removeItem(`user_profile_${u.id}`);
      } catch (e) {}
    }
    clearStoredAuth();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('mka_preferred_language');
      localStorage.removeItem('mka_dynamic_ui');
    }
    mockAuthService.logout();
  },
};

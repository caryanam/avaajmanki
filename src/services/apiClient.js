import axios from 'axios';
import { API_BASE_URL, IS_MOCK_ENABLED, isMockAuthToken } from '../config/env.js';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

const getStorage = () => (typeof localStorage !== 'undefined' ? localStorage : null);

export const clearStoredAuth = () => {
  const storage = getStorage();
  if (!storage) return;
  storage.removeItem('auth_token');
  storage.removeItem('auth_user');
  storage.removeItem('user_profile');
  storage.removeItem('mka_admin_logged_in');
};

const extractPath = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  const withoutOrigin = url.replace(/^https?:\/\/[^/]+/i, '');
  return withoutOrigin.split('?')[0].split('#')[0];
};

export const isPublicAuthEndpoint = (url = '') => {
  const path = extractPath(url);
  return path.startsWith('/api/auth/');
};

export const isPublicReadEndpoint = (method = 'get', url = '') => {
  if (String(method).toLowerCase() !== 'get') return false;
  const path = extractPath(url);
  if (
    path === '/api/posts' ||
    (path.startsWith('/api/posts/') &&
      !path.startsWith('/api/posts/saved') &&
      !path.startsWith('/api/posts/me') &&
      !path.startsWith('/api/posts/liked'))
  ) {
    return true;
  }
  if (
    path === '/api/topics' ||
    path.startsWith('/api/topics/') ||
    path === '/api/pulse' ||
    path.startsWith('/api/pulse/') ||
    path === '/api/v1/pulse' ||
    path.startsWith('/api/v1/pulse/') ||
    path === '/api/pulse-items' ||
    path.startsWith('/api/pulse-items/') ||
    path === '/api/v1/pulse-items' ||
    path.startsWith('/api/v1/pulse-items/') ||
    path === '/api/music/tracks' ||
    path.startsWith('/api/music/tracks/') ||
    path === '/api/mood/india' ||
    path === '/api/report-reasons'
  ) {
    return true;
  }
  if (path.startsWith('/api/profile/') && !path.startsWith('/api/profile/me') && path !== '/api/profile/check-username') {
    return true;
  }
  if (
    path.startsWith('/api/users/') &&
    !path.startsWith('/api/users/me') &&
    path !== '/api/users/muted' &&
    path !== '/api/users/blocked' &&
    path !== '/api/users/hidden-posts'
  ) {
    return true;
  }
  return false;
};

const stripAuthHeader = (headers) => {
  if (!headers) return;
  delete headers.Authorization;
  delete headers.authorization;
  if (typeof headers.delete === 'function') {
    headers.delete('Authorization');
    headers.delete('authorization');
  }
};

// Request Interceptor: Attach valid Bearer token only when needed, never attach mock/stale tokens, & handle FormData headers
apiClient.interceptors.request.use(
  (config) => {
    const storage = getStorage();
    const rawToken = storage?.getItem('auth_token');
    const cleanToken = typeof rawToken === 'string' ? rawToken.trim() : '';

    if (isMockAuthToken(cleanToken)) {
      stripAuthHeader(config.headers);
      if (!IS_MOCK_ENABLED) {
        clearStoredAuth();
      }
    } else if (isPublicAuthEndpoint(config.url)) {
      stripAuthHeader(config.headers);
    } else if (cleanToken && cleanToken !== 'null' && cleanToken !== 'undefined') {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${cleanToken}`;
    } else {
      stripAuthHeader(config.headers);
    }

    if (config.data instanceof FormData && config.headers) {
      delete config.headers['Content-Type'];
      delete config.headers['content-type'];
      if (typeof config.headers.delete === 'function') {
        config.headers.delete('Content-Type');
        config.headers.delete('content-type');
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Handle network errors, 401 Unauthorized safely, and 429 Rate Limiting
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response && error.code !== 'ERR_CANCELED') {
      error.isNetworkError = true;
    }

    if (error.response && error.response.status === 429) {
      const retryAfter = error.response.headers && error.response.headers['retry-after'];
      const serverMsg = error.response.data?.message;
      const message = serverMsg || (retryAfter ? `Too many requests. Please wait ${retryAfter} seconds.` : 'Too many requests. Please slow down.');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mka:toast', { detail: { message, type: 'error' } }));
      }
    }

    if (error.response && error.response.status === 401) {
      const reqUrl = error.config?.url || '';
      const reqMethod = error.config?.method || 'get';

      // Do not treat invalid credentials on /api/auth/* as an expired session
      if (!isPublicAuthEndpoint(reqUrl)) {
        const hadAuthHeader = Boolean(
          error.config?.headers?.Authorization ||
          error.config?.headers?.authorization ||
          (typeof error.config?.headers?.get === 'function' && error.config.headers.get('Authorization'))
        );

        clearStoredAuth();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('mka:auth-expired'));
        }

        // If a public GET endpoint (e.g. GET /api/posts) failed due to a stale/expired token, retry once without Authorization
        if (hadAuthHeader && error.config && !error.config._retriedWithoutAuth && isPublicReadEndpoint(reqMethod, reqUrl)) {
          const retryConfig = { ...error.config, _retriedWithoutAuth: true };
          if (retryConfig.headers) {
            if (typeof retryConfig.headers.clone === 'function') {
              retryConfig.headers = retryConfig.headers.clone();
            } else if (typeof retryConfig.headers.delete !== 'function') {
              retryConfig.headers = { ...retryConfig.headers };
            }
            stripAuthHeader(retryConfig.headers);
          }
          return apiClient.request(retryConfig);
        }

        if (typeof window !== 'undefined') {
          const publicPaths = ['/', '', '/home', '/explore', '/index.html', '/about', '/privacy-policy', '/community-guidelines', '/child-safety', '/child-safety-standards', '/contact', '/faq', '/delete-account', '/login', '/admin/login', '/register', '/forgot-password'];
          const currentPath = window.location.pathname.split('?')[0].replace(/\/+$/, '') || '/';
          const isPublic = publicPaths.includes(currentPath) || currentPath.startsWith('/pulse') || currentPath.startsWith('/topic') || currentPath.startsWith('/post') || currentPath.startsWith('/explore');

          if (!isPublic) {
            window.location.href = currentPath.startsWith('/admin') ? '/admin/login' : '/login';
          }
        }
      }
    }
    return Promise.reject(error);
  }
);

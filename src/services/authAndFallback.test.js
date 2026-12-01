import { test } from 'node:test';
import assert from 'node:assert/strict';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, val) {
      store.set(key, String(val));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = createMemoryStorage();
}

const {
  API_BASE_URL,
  IS_MOCK_ENABLED,
  isMockFallbackEnabled,
  isMockAuthToken,
} = await import('../config/env.js');
const { apiClient, isPublicAuthEndpoint, isPublicReadEndpoint } = await import('./apiClient.js');
const { authService } = await import('./authService.js');
const { apiAdminService } = await import('./apiAdminService.js');
const { apiPostService } = await import('./apiPostService.js');
const { apiCommentService } = await import('./apiCommentService.js');
const { apiNotificationService } = await import('./apiNotificationService.js');
const { apiProfileService } = await import('./apiProfileService.js');
const { apiReportService } = await import('./apiReportService.js');
const { apiAiService } = await import('./apiAiService.js');
const { apiTopicService } = await import('./apiTopicService.js');

const createNetworkErr = (msg = 'Network Error') => {
  const err = new Error(msg);
  err.isNetworkError = true;
  return err;
};

test('Environment & mock gating configuration', async (t) => {
  await t.test('IS_MOCK_ENABLED is false in non-local/non-DEV environments', () => {
    assert.equal(IS_MOCK_ENABLED, false);
    assert.equal(isMockFallbackEnabled({ DEV: false, VITE_ENVIRONMENT: 'production', VITE_ENABLE_MOCK_AUTH: 'true' }), false);
    assert.equal(isMockFallbackEnabled({ DEV: true, VITE_ENVIRONMENT: 'production', VITE_ENABLE_MOCK_AUTH: 'true' }), false);
    assert.equal(isMockFallbackEnabled({ DEV: true, VITE_ENVIRONMENT: 'testing', VITE_ENABLE_MOCK_AUTH: 'true' }), false);
    assert.equal(isMockFallbackEnabled({ DEV: true, VITE_ENVIRONMENT: 'local' }), false);
    assert.equal(isMockFallbackEnabled({ DEV: true, VITE_ENVIRONMENT: 'local', VITE_ENABLE_MOCK_AUTH: 'true' }), true);
  });

  await t.test('API_BASE_URL preserves production default', () => {
    assert.equal(API_BASE_URL, 'https://api.awaazmanki.com');
  });

  await t.test('isMockAuthToken detects mock tokens accurately', () => {
    assert.equal(isMockAuthToken('mock_token'), true);
    assert.equal(isMockAuthToken('mock-123'), true);
    assert.equal(isMockAuthToken('eyJhbGciOiJIUzI1NiJ9.abc.def'), false);
    assert.equal(isMockAuthToken(null), false);
  });
});

test('authService — cleanIdentifier scope, no mock fallback, no fake OTP success', async (t) => {
  await t.test('login failure on network error rejects cleanly without ReferenceError or mock user', async () => {
    localStorage.clear();
    const originalPost = apiClient.post;
    apiClient.post = async () => {
      throw createNetworkErr('Network Error');
    };

    try {
      await assert.rejects(
        () => authService.login('  user@example.com  ', 'Password@123'),
        (err) => {
          assert.equal(err instanceof ReferenceError, false, 'Must not throw ReferenceError');
          assert.match(err.message, /unable to reach the authentication server/i);
          return true;
        }
      );
      await assert.rejects(
        () => authService.login('admin@example.com', 'Admin@123', { allowMockFallback: false }),
        (err) => {
          assert.match(err.message, /admin authentication requires the backend server/i);
          return true;
        }
      );
      assert.equal(localStorage.getItem('auth_token'), null);
      assert.equal(localStorage.getItem('auth_user'), null);
      assert.equal(authService.getCurrentUser(), null);
    } finally {
      apiClient.post = originalPost;
    }
  });

  await t.test('login trims identifier and succeeds with real backend response', async () => {
    localStorage.clear();
    const originalPost = apiClient.post;
    const originalGet = apiClient.get;
    let capturedBody = null;

    apiClient.post = async (_url, body) => {
      capturedBody = body;
      return {
        data: {
          success: true,
          data: {
            token: 'real.jwt.token',
            userId: 10,
            email: 'user@example.com',
            fullName: 'Test User',
            role: 'USER',
          },
        },
      };
    };
    apiClient.get = async () => ({
      data: { success: true, data: { userId: 10, username: 'quietvoice' } },
    });

    try {
      const res = await authService.login('  user@example.com  ', 'Secret@123');
      assert.equal(capturedBody.identifier, 'user@example.com');
      assert.equal(capturedBody.email, 'user@example.com');
      assert.equal(res.user.token, 'real.jwt.token');
      assert.equal(res.hasProfile, true);
      assert.equal(authService.getCurrentUser()?.userId, 10);
      authService.logout();
      assert.equal(authService.getCurrentUser(), null);
    } finally {
      apiClient.post = originalPost;
      apiClient.get = originalGet;
    }
  });

  await t.test('getCurrentUser ignores and clears stale mock tokens when mock mode is disabled', () => {
    localStorage.clear();
    localStorage.setItem('auth_token', 'mock_token');
    localStorage.setItem('auth_user', JSON.stringify({ id: 'user_1', username: '@mock', token: 'mock_token' }));

    assert.equal(authService.getCurrentUser(), null);
    assert.equal(localStorage.getItem('auth_token'), null);
    assert.equal(localStorage.getItem('auth_user'), null);
  });

  await t.test('OTP and registration methods reject on backend failure instead of returning fake success', async () => {
    const originalPost = apiClient.post;
    apiClient.post = async () => {
      throw createNetworkErr('Network Error');
    };

    try {
      await assert.rejects(() => authService.register({ fullName: 'A', email: 'a@b.com', mobileNumber: '9876543210', password: 'Password@1' }));
      await assert.rejects(() => authService.verifyEmail('a@b.com', '123456'));
      await assert.rejects(() => authService.resendEmailOtp('a@b.com'));
      await assert.rejects(() => authService.verifyMobile('9876543210', '123456'));
      await assert.rejects(() => authService.resendMobileOtp('9876543210'));
      await assert.rejects(() => authService.forgotPassword('a@b.com'));
      await assert.rejects(() => authService.verifyForgotPasswordOtp('a@b.com', '123456'));
      await assert.rejects(() => authService.resetPassword('a@b.com', '123456', 'Password@1'));
    } finally {
      apiClient.post = originalPost;
    }
  });
});

test('apiClient — public endpoints and bearer token handling', async (t) => {
  await t.test('classifies public auth and read endpoints accurately', () => {
    assert.equal(isPublicAuthEndpoint('/api/auth/login'), true);
    assert.equal(isPublicAuthEndpoint('/api/posts'), false);
    assert.equal(isPublicReadEndpoint('get', '/api/posts'), true);
    assert.equal(isPublicReadEndpoint('get', '/api/posts?page=0&size=50'), true);
    assert.equal(isPublicReadEndpoint('get', '/api/posts/me'), false);
    assert.equal(isPublicReadEndpoint('get', '/api/posts/saved'), false);
    assert.equal(isPublicReadEndpoint('post', '/api/posts'), false);
    assert.equal(isPublicReadEndpoint('get', '/api/profile/me'), false);
    assert.equal(isPublicReadEndpoint('get', '/api/profile/quietvoice'), true);
  });

  await t.test('request interceptor strips mock tokens and skips auth header on /api/auth/*', async () => {
    localStorage.clear();
    localStorage.setItem('auth_token', 'mock_token');
    const reqHandler = apiClient.interceptors.request.handlers[0].fulfilled;

    const postsConfig = await reqHandler({ url: '/api/posts', method: 'get', headers: {} });
    assert.equal(postsConfig.headers.Authorization, undefined);
    assert.equal(localStorage.getItem('auth_token'), null);

    localStorage.setItem('auth_token', 'valid.jwt.token');
    const loginConfig = await reqHandler({ url: '/api/auth/login', method: 'post', headers: {} });
    assert.equal(loginConfig.headers.Authorization, undefined);

    const authPostsConfig = await reqHandler({ url: '/api/posts', method: 'get', headers: {} });
    assert.equal(authPostsConfig.headers.Authorization, 'Bearer valid.jwt.token');
  });

  await t.test('401 on public GET /api/posts with stale JWT clears token and retries without Authorization', async () => {
    localStorage.clear();
    localStorage.setItem('auth_token', 'expired.jwt.token');
    localStorage.setItem('auth_user', JSON.stringify({ id: 1 }));

    const originalRequest = apiClient.request;
    let retriedConfig = null;
    apiClient.request = async (cfg) => {
      retriedConfig = cfg;
      return { data: { success: true, data: { content: [] } } };
    };

    try {
      const errHandler = apiClient.interceptors.response.handlers[0].rejected;
      const result = await errHandler({
        response: { status: 401 },
        config: {
          url: '/api/posts',
          method: 'get',
          headers: { Authorization: 'Bearer expired.jwt.token' },
        },
      });
      assert.equal(result.data.success, true);
      assert.equal(retriedConfig._retriedWithoutAuth, true);
      assert.equal(retriedConfig.headers.Authorization, undefined);
      assert.equal(localStorage.getItem('auth_token'), null);
    } finally {
      apiClient.request = originalRequest;
    }
  });
});

test('API services — no silent mock data or fake success on production failures', async (t) => {
  await t.test('apiPostService rejects on failed calls instead of returning fake success/empty', async () => {
    localStorage.clear();
    const originalGet = apiClient.get;
    const originalPost = apiClient.post;
    const originalDelete = apiClient.delete;
    apiClient.get = async () => { throw createNetworkErr(); };
    apiClient.post = async () => { throw createNetworkErr(); };
    apiClient.delete = async () => { throw createNetworkErr(); };

    try {
      await assert.rejects(() => apiPostService.getPosts());
      await assert.rejects(() => apiPostService.getPostById(1));
      await assert.rejects(() => apiPostService.savePost(1));
      await assert.rejects(() => apiPostService.unsavePost(1));
      await assert.rejects(() => apiPostService.getSavedPosts());
      await assert.rejects(() => apiPostService.getMyPosts());
      await assert.rejects(() => apiPostService.getLikedPosts());
      await assert.rejects(() => apiPostService.reactToPost(1, 'RELATE'));
      await assert.rejects(() => apiPostService.unreactToPost(1));
    } finally {
      apiClient.get = originalGet;
      apiClient.post = originalPost;
      apiClient.delete = originalDelete;
    }
  });

  await t.test('apiCommentService rejects on failed calls while preserving TOPIC_OPINION empty state', async () => {
    const emptyTopicComments = await apiCommentService.getCommentsByPostId('TOPIC_OPINION_1');
    assert.deepEqual(emptyTopicComments.data.content, []);

    const originalGet = apiClient.get;
    const originalPost = apiClient.post;
    const originalDelete = apiClient.delete;
    apiClient.get = async () => { throw createNetworkErr(); };
    apiClient.post = async () => { throw createNetworkErr(); };
    apiClient.delete = async () => { throw createNetworkErr(); };

    try {
      await assert.rejects(() => apiCommentService.getMyComments());
      await assert.rejects(() => apiCommentService.getCommentsByPostId(1));
      await assert.rejects(() => apiCommentService.createComment(1, 'hello'));
      await assert.rejects(() => apiCommentService.replyToComment(1, 'reply'));
      await assert.rejects(() => apiCommentService.likeComment(1));
      await assert.rejects(() => apiCommentService.unlikeComment(1));
      await assert.rejects(() => apiCommentService.reactToComment(1, 'HEART'));
      await assert.rejects(() => apiCommentService.unreactToComment(1));
    } finally {
      apiClient.get = originalGet;
      apiClient.post = originalPost;
      apiClient.delete = originalDelete;
    }
  });

  await t.test('apiNotificationService rejects on failed calls', async () => {
    localStorage.clear();
    const originalGet = apiClient.get;
    const originalPut = apiClient.put;
    const originalDelete = apiClient.delete;
    apiClient.get = async () => { throw createNetworkErr(); };
    apiClient.put = async () => { throw createNetworkErr(); };
    apiClient.delete = async () => { throw createNetworkErr(); };

    try {
      await assert.rejects(() => apiNotificationService.getNotifications());
      await assert.rejects(() => apiNotificationService.getUnreadCount());
      await assert.rejects(() => apiNotificationService.markAsRead(1));
      await assert.rejects(() => apiNotificationService.markAllAsRead());
      await assert.rejects(() => apiNotificationService.deleteNotification(1));
    } finally {
      apiClient.get = originalGet;
      apiClient.put = originalPut;
      apiClient.delete = originalDelete;
    }
  });

  await t.test('apiProfileService rejects on failed calls and preserves 404 status', async () => {
    localStorage.clear();
    const originalGet = apiClient.get;
    apiClient.get = async () => {
      const err = new Error('Not Found');
      err.response = { status: 404, data: { message: 'Profile not found' } };
      throw err;
    };

    try {
      await assert.rejects(
        () => apiProfileService.getMyProfile(),
        (err) => err.status === 404
      );
      await assert.rejects(() => apiProfileService.getPublicProfile('quietvoice'));
      await assert.rejects(() => apiProfileService.getMyTopTopics());
      await assert.rejects(() => apiProfileService.getMyRecentActivity());
    } finally {
      apiClient.get = originalGet;
    }
  });

  await t.test('apiReportService and apiAdminService reject on failed calls', async () => {
    const originalGet = apiClient.get;
    const originalPost = apiClient.post;
    const originalPut = apiClient.put;
    apiClient.get = async () => { throw createNetworkErr(); };
    apiClient.post = async () => { throw createNetworkErr(); };
    apiClient.put = async () => { throw createNetworkErr(); };

    try {
      await assert.rejects(() => apiReportService.getReportReasons());
      await assert.rejects(() => apiReportService.reportPost(1, 'SPAM'));
      await assert.rejects(() => apiReportService.reportComment(1, 'SPAM'));
      await assert.rejects(() => apiReportService.getMyReports());

      await assert.rejects(() => apiAdminService.getDashboard());
      await assert.rejects(() => apiAdminService.getReports());
      await assert.rejects(() => apiAdminService.resolveReport(1));
      await assert.rejects(() => apiAdminService.rejectReport(1));
    } finally {
      apiClient.get = originalGet;
      apiClient.post = originalPost;
      apiClient.put = originalPut;
    }
  });

  await t.test('apiAiService rejects on failed voiceToText instead of returning simulated transcription', async () => {
    const originalPost = apiClient.post;
    apiClient.post = async () => { throw createNetworkErr(); };

    try {
      const fakeBlob = new Blob(['audio'], { type: 'audio/webm' });
      await assert.rejects(() => apiAiService.voiceToText(fakeBlob, 'EN'));
    } finally {
      apiClient.post = originalPost;
    }
  });

  await t.test('apiTopicService rejects on failed calls and preserves legitimate empty responses', async () => {
    const originalGet = apiClient.get;

    apiClient.get = async () => { throw createNetworkErr(); };
    try {
      await assert.rejects(() => apiTopicService.getParentTopics());
      await assert.rejects(() => apiTopicService.getMyTopics());
    } finally {
      apiClient.get = originalGet;
    }

    apiClient.get = async (url) => {
      if (url === '/api/topics/parents') return { data: { success: true, data: [] } };
      if (url === '/api/topics/me') return { data: { success: true, data: [] } };
      return { data: { success: true, data: [] } };
    };
    try {
      assert.deepEqual(await apiTopicService.getParentTopics(), []);
      assert.deepEqual(await apiTopicService.getMyTopics(), []);
    } finally {
      apiClient.get = originalGet;
    }
  });
});

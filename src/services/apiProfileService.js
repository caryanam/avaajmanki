import { apiClient } from './apiClient.js';
import { mockAuthService } from './mockAuthService.js';
import { IS_MOCK_ENABLED, isMockAuthToken } from '../config/env.js';

export const apiProfileService = {
  // GET /api/profile/me
  async getMyProfile() {
    const isAdminRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
    const isAdminUser = typeof localStorage !== 'undefined' && (localStorage.getItem('admin_token') || localStorage.getItem('is_admin'));
    if (isAdminRoute || isAdminUser) {
      return { success: true, data: null };
    }

    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const isMock = IS_MOCK_ENABLED && (!token || isMockAuthToken(token));
    if (isMock) {
      const u = mockAuthService.getCurrentUser();
      const stored = u?.id ? (localStorage.getItem(`user_profile_${u.id}`) || localStorage.getItem('user_profile')) : localStorage.getItem('user_profile');
      if (stored) {
        try { return { success: true, data: JSON.parse(stored) }; } catch (e) {}
      }
      return { success: true, data: u };
    }

    try {
      const response = await apiClient.get('/api/profile/me');
      return response.data;
    } catch (err) {
      if (err.response?.status === 401) throw err;
      if (IS_MOCK_ENABLED && !err.response) {
        const u = mockAuthService.getCurrentUser();
        const stored = u?.id ? (localStorage.getItem(`user_profile_${u.id}`) || localStorage.getItem('user_profile')) : localStorage.getItem('user_profile');
        if (stored) {
          try { return { success: true, data: JSON.parse(stored) }; } catch (e) {}
        }
        return { success: true, data: u };
      }
      if (!err.status && err.response?.status) {
        err.status = err.response.status;
      }
      throw err;
    }
  },

  // GET /api/profile/check-username
  async checkUsername(username) {
    try {
      const cleanUsername = username ? (username.startsWith('@') ? username.slice(1) : username) : '';
      const response = await apiClient.get('/api/profile/check-username', {
        params: { username: cleanUsername },
      });
      return response.data;
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      throw err;
    }
  },

  // POST /api/profile
  async createProfile(data) {
    try {
      const cleanData = {
        ...data,
        username: data?.username ? (data.username.startsWith('@') ? data.username.slice(1) : data.username) : data?.username,
      };
      const response = await apiClient.post('/api/profile', cleanData);
      return response.data;
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      throw err;
    }
  },

  // PUT /api/profile
  async updateProfile(data) {
    try {
      const cleanData = {
        ...data,
        username: data?.username ? (data.username.startsWith('@') ? data.username.slice(1) : data.username) : data?.username,
      };
      const response = await apiClient.put('/api/profile', cleanData);
      return response.data;
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      throw err;
    }
  },

  // GET /api/profile/:username
  async getPublicProfile(username) {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const isMock = IS_MOCK_ENABLED && (!token || isMockAuthToken(token));
    const cleanUsername = username ? (username.startsWith('@') ? username.slice(1) : username) : 'anonymous';

    if (isMock) {
      const stored = localStorage.getItem(`user_profile_${cleanUsername}`);
      if (stored) {
        try { return { success: true, data: JSON.parse(stored) }; } catch (e) {}
      }
      return {
        success: true,
        data: {
          username: `@${cleanUsername}`,
          fullName: 'Anonymous Author',
          bio: `Anonymous author on Man Ki Aavaj`,
          joinedDate: new Date().toISOString(),
        },
      };
    }

    try {
      const response = await apiClient.get(`/api/profile/${encodeURIComponent(cleanUsername)}`);
      return response.data;
    } catch (err) {
      if (IS_MOCK_ENABLED && !err.response) {
        const stored = localStorage.getItem(`user_profile_${cleanUsername}`);
        if (stored) {
          try { return { success: true, data: JSON.parse(stored) }; } catch (e) {}
        }
        return {
          success: true,
          data: {
            username: `@${cleanUsername}`,
            fullName: 'Anonymous Author',
            bio: `Anonymous author on Man Ki Aavaj`,
            joinedDate: new Date().toISOString(),
          },
        };
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },

  // GET /api/profile/me/stats
  async getMyProfileStats() {
    try {
      const response = await apiClient.get('/api/profile/me/stats');
      return response.data;
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      throw err;
    }
  },

  // GET /api/profile/me/top-topics
  async getMyTopTopics() {
    try {
      const response = await apiClient.get('/api/profile/me/top-topics');
      return response.data;
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      throw err;
    }
  },

  // GET /api/profile/me/recent-activity
  async getMyRecentActivity() {
    try {
      const response = await apiClient.get('/api/profile/me/recent-activity');
      return response.data;
    } catch (err) {
      if (err.response?.data) {
        throw err.response.data;
      }
      throw err;
    }
  },

  // DELETE /api/profile
  async deleteProfile() {
    try {
      const response = await apiClient.delete('/api/profile');
      return response.data;
    } catch (err) {
      if (err.response) {
        throw err.response.data;
      }
      throw err;
    }
  },
};

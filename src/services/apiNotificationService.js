import { apiClient } from './apiClient.js';
import { mockNotificationService } from './mockNotificationService.js';
import { IS_MOCK_ENABLED, isMockAuthToken } from '../config/env.js';

const isMockMode = () => {
  if (!IS_MOCK_ENABLED) return false;
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_token') : null;
  return !token || isMockAuthToken(token);
};

export const apiNotificationService = {
  // GET /api/notifications?page=0&size=20
  async getNotifications(params = {}) {
    const userStr = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_user') : null;
    let userHandle = null;
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        userHandle = u.username || u.email?.split('@')[0];
      } catch (e) {}
    }

    if (isMockMode()) {
      const mockNotifs = mockNotificationService.getUserNotifications(userHandle);
      return {
        success: true,
        data: {
          content: mockNotifs,
          totalElements: mockNotifs.length,
          totalPages: 1,
          number: 0,
          size: mockNotifs.length,
        },
      };
    }

    try {
      const response = await apiClient.get('/api/notifications', {
        params: {
          page: params.page || 0,
          size: params.size || 20,
          ...params,
        },
      });
      return response.data;
    } catch (err) {
      if (IS_MOCK_ENABLED && (err.isNetworkError || !err.response)) {
        console.warn('[Notifications] Backend offline, fallback to local mock storage:', err);
        const mockNotifs = mockNotificationService.getUserNotifications(userHandle);
        return {
          success: true,
          data: {
            content: mockNotifs,
            totalElements: mockNotifs.length,
            totalPages: 1,
            number: 0,
            size: mockNotifs.length,
          },
        };
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },

  // GET /api/notifications/unread-count
  async getUnreadCount() {
    if (isMockMode()) {
      const count = mockNotificationService.getUnreadCount();
      return { success: true, data: count };
    }

    try {
      const response = await apiClient.get('/api/notifications/unread-count');
      return response.data;
    } catch (err) {
      if (IS_MOCK_ENABLED && (err.isNetworkError || !err.response)) {
        const count = mockNotificationService.getUnreadCount();
        return { success: true, data: count };
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },

  // PUT /api/notifications/{id}/read
  async markAsRead(id) {
    if (isMockMode()) {
      mockNotificationService.markAsRead(id);
      return { success: true, message: 'Notification marked as read.' };
    }

    try {
      const response = await apiClient.put(`/api/notifications/${id}/read`);
      return response.data;
    } catch (err) {
      if (IS_MOCK_ENABLED && (err.isNetworkError || !err.response)) {
        mockNotificationService.markAsRead(id);
        return { success: true, message: 'Notification marked as read.' };
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },

  // PUT /api/notifications/read-all
  async markAllAsRead() {
    if (isMockMode()) {
      mockNotificationService.markAllAsRead();
      return { success: true, message: 'All notifications marked as read.' };
    }

    try {
      const response = await apiClient.put('/api/notifications/read-all');
      return response.data;
    } catch (err) {
      if (IS_MOCK_ENABLED && (err.isNetworkError || !err.response)) {
        mockNotificationService.markAllAsRead();
        return { success: true, message: 'All notifications marked as read.' };
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },

  // DELETE /api/notifications/{id}
  async deleteNotification(id) {
    if (isMockMode()) {
      mockNotificationService.deleteNotification(id);
      return { success: true, message: 'Notification deleted.' };
    }

    try {
      const response = await apiClient.delete(`/api/notifications/${id}`);
      return response.data;
    } catch (err) {
      if (IS_MOCK_ENABLED && (err.isNetworkError || !err.response)) {
        mockNotificationService.deleteNotification(id);
        return { success: true, message: 'Notification deleted.' };
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },
};

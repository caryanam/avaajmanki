import { apiClient } from './apiClient.js';
import { IS_MOCK_ENABLED, isMockAuthToken } from '../config/env.js';

const isMockMode = () => {
  if (!IS_MOCK_ENABLED) return false;
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_token') : null;
  return isMockAuthToken(token);
};

const getMockData = () => {
  try {
    const userMood = localStorage.getItem('mka_mock_user_mood') || null;
    const moodCounts = JSON.parse(localStorage.getItem('mka_mock_mood_votes') || '{}');
    let totalVotes = 0;
    Object.values(moodCounts).forEach(cnt => { totalVotes += (Number(cnt) || 0); });
    return { success: true, data: { userMood, totalVotes, moodCounts } };
  } catch {
    return { success: true, data: { userMood: null, totalVotes: 0, moodCounts: {} } };
  }
};

const setMockVote = (mood) => {
  try {
    let userMood = localStorage.getItem('mka_mock_user_mood') || null;
    let moodCounts = JSON.parse(localStorage.getItem('mka_mock_mood_votes') || '{}');
    const cleanMood = mood ? mood.trim().toUpperCase() : '';

    if (userMood && moodCounts[userMood] > 0) {
      moodCounts[userMood] = Math.max(0, moodCounts[userMood] - 1);
    }

    if (userMood === cleanMood) {
      userMood = null;
      localStorage.removeItem('mka_mock_user_mood');
    } else {
      userMood = cleanMood;
      moodCounts[cleanMood] = (moodCounts[cleanMood] || 0) + 1;
      localStorage.setItem('mka_mock_user_mood', cleanMood);
    }

    localStorage.setItem('mka_mock_mood_votes', JSON.stringify(moodCounts));
    let totalVotes = 0;
    Object.values(moodCounts).forEach(cnt => { totalVotes += (Number(cnt) || 0); });

    return { success: true, data: { userMood, totalVotes, moodCounts } };
  } catch {
    return getMockData();
  }
};

export const apiMoodService = {
  // GET /api/mood/india
  async getMoodOfIndia() {
    if (isMockMode()) {
      return getMockData();
    }
    try {
      const response = await apiClient.get('/api/mood/india');
      if (response.data && response.data.data) {
        return response.data;
      }
      if (IS_MOCK_ENABLED) {
        return getMockData();
      }
      throw new Error(response.data?.message || 'Unable to fetch Mood of India.');
    } catch (err) {
      if (IS_MOCK_ENABLED && !err.response) {
        return getMockData();
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },

  // POST /api/mood/india?mood=LOVE
  async voteMood(mood) {
    if (isMockMode()) {
      return setMockVote(mood);
    }
    try {
      const response = await apiClient.post(`/api/mood/india?mood=${encodeURIComponent(mood)}`);
      if (response.data && response.data.data) {
        return response.data;
      }
      if (IS_MOCK_ENABLED) {
        return setMockVote(mood);
      }
      throw new Error(response.data?.message || 'Unable to submit mood vote.');
    } catch (err) {
      if (IS_MOCK_ENABLED && !err.response) {
        return setMockVote(mood);
      }
      if (err.response?.data) throw err.response.data;
      throw err;
    }
  },
};

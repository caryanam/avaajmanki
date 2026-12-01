import { apiClient } from './apiClient.js';
import { IS_MOCK_ENABLED } from '../config/env.js';

export const apiAiService = {
  // POST /api/ai/voice-to-text (multipart/form-data, fields: file, optional language)
  async voiceToText(audioBlob, language = null) {
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'voice_recording.webm');
      if (language) {
        formData.append('language', language);
      }

      const response = await apiClient.post('/api/ai/voice-to-text', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (err) {
      if (err.response?.data) throw err.response.data;
      if (IS_MOCK_ENABLED && (err.isNetworkError || !err.response)) {
        console.warn('Backend AI service offline. Returning simulated voice transcription.');
        return {
          success: true,
          data: {
            text: 'Simulated voice recording transcription: Sharing my thoughts freely and anonymously.',
            detectedLanguage: 'EN',
          },
        };
      }
      throw err;
    }
  },
};

import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'rps_auth_token';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error?.response?.data?.error?.message ||
      error?.message ||
      'Request failed. Please try again.';
    const normalized = new Error(message);
    normalized.status = error?.response?.status;
    normalized.code = error?.response?.data?.error?.code;
    normalized.details = error?.response?.data?.error?.details;
    return Promise.reject(normalized);
  }
);

export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  me: () => api.get('/auth/me').then((r) => r.data.data.user),
  updateProfile: (payload) => api.put('/auth/profile', payload).then((r) => r.data.data.user),
  changePassword: (payload) => api.put('/auth/password', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
};

export const papersApi = {
  upload: (file, { title, onUploadProgress, signal } = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);
    formData.append('autoProcess', 'true');
    return api
      .post('/papers/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress,
        signal,
      })
      .then((r) => r.data.data);
  },
  importFromUrl: (payload) => api.post('/papers/import-url', payload).then((r) => r.data.data),
  list: (params) => api.get('/papers', { params }).then((r) => r.data.data),
  getById: (id, includePages = false) =>
    api.get(`/papers/${id}`, { params: { includePages } }).then((r) => r.data.data.paper),
  getStatus: (id) => api.get(`/papers/${id}/status`).then((r) => r.data.data),
  process: (id, forceRegenerate = false) =>
    api.post(`/papers/${id}/process`, { forceRegenerate }).then((r) => r.data),
  delete: (id) => api.delete(`/papers/${id}`).then((r) => r.data),
  getPdfStreamUrl: (id) => {
    const token = encodeURIComponent(getStoredToken());
    return `${API_BASE_URL}/papers/${id}/file?token=${token}`;
  },
};

export const summariesApi = {
  get: (paperId) => api.get(`/summaries/${paperId}`).then((r) => r.data.data),
  regenerate: (paperId) => api.post(`/summaries/${paperId}/regenerate`).then((r) => r.data),
  exportBlob: (paperId, format = 'markdown') =>
    api
      .get(`/summaries/${paperId}/export`, {
        params: { format },
        responseType: 'blob',
      })
      .then((r) => r.data),
};

export const dashboardApi = {
  getStats: () => api.get('/dashboard/stats').then((r) => r.data.data),
  getRecent: () => api.get('/dashboard/recent').then((r) => r.data.data),
};

export const systemApi = {
  getStatus: () => api.get('/system/status').then((r) => r.data.data),
};

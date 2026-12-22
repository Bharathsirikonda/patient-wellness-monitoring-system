import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1',
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('wellness_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('wellness_token');
      localStorage.removeItem('wellness_user');
      window.dispatchEvent(new Event('wellness:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export const auth = {
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  register: (data) => api.post('/auth/register', data).then((r) => r.data)
};

export const admin = {
  listUsers: () => api.get('/admin/users').then((r) => r.data),
  createDoctor: (data) => api.post('/admin/users/doctors', data).then((r) => r.data),
  setUserEnabled: (id, enabled) =>
    api.patch(`/admin/users/${id}/enabled`, null, { params: { enabled } }).then((r) => r.data)
};

export const patients = {
  list: () => api.get('/patients').then((r) => r.data),
  get: (id) => api.get(`/patients/${id}`).then((r) => r.data),
  create: (data) => api.post('/patients', data).then((r) => r.data),
  update: (id, data) => api.put(`/patients/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/patients/${id}`)
};

export const plans = {
  list: (patientId) => api.get('/plans', { params: patientId ? { patientId } : {} }).then((r) => r.data),
  create: (data) => api.post('/plans', data).then((r) => r.data),
  update: (id, data) => api.put(`/plans/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/plans/${id}`)
};

export const progress = {
  list: (patientId, params = {}) => api.get('/progress', { params: { patientId, ...params } }).then((r) => r.data),
  record: (data) => api.post('/progress', data).then((r) => r.data),
  summary: (id, days = 30) => api.get(`/progress/summary/${id}`, { params: { days } }).then((r) => r.data)
};

export const notifications = {
  list: (patientId) => api.get('/notifications', { params: patientId ? { patientId } : {} }).then((r) => r.data),
  create: (data) => api.post('/notifications', data).then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data)
};

export const reports = {
  list: (patientId) => api.get('/reports', { params: { patientId } }).then((r) => r.data),
  generate: (id, period = 'MONTHLY') => api.post(`/reports/generate/${id}`, null, { params: { period } }).then((r) => r.data)
};

export default api;

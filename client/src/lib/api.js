import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || '/api';

let accessToken = null;
const tokenListeners = new Set();
const expiryListeners = new Set();

export const tokenStore = {
  get: () => accessToken,
  set(token) {
    accessToken = token;
    tokenListeners.forEach((fn) => fn(token));
  },
  subscribe(fn) {
    tokenListeners.add(fn);
    return () => tokenListeners.delete(fn);
  },
};

export function onSessionExpired(fn) {
  expiryListeners.add(fn);
  return () => expiryListeners.delete(fn);
}

export const api = axios.create({ baseURL: API_URL, withCredentials: true });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// Share one in-flight refresh so the rotating refresh token is never sent twice.
let refreshPromise = null;

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_URL}/auth/refresh`, null, { withCredentials: true })
      .then((res) => {
        tokenStore.set(res.data.data.accessToken);
        return res.data.data;
      })
      .catch((err) => {
        tokenStore.set(null);
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error;
    const isAuthCall = config?.url?.startsWith('/auth/');
    if (response?.status === 401 && config && !config._retried && !isAuthCall) {
      config._retried = true;
      try {
        await refreshAccessToken();
        return api(config);
      } catch {
        expiryListeners.forEach((fn) => fn());
      }
    }
    return Promise.reject(error);
  },
);

export const unwrap = (res) => res.data.data;
export const unwrapPage = (res) => ({ items: res.data.data, meta: res.data.meta });

export function getErrorMessage(error, fallback = 'Something went wrong') {
  if (!error) return fallback;
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === 'ERR_NETWORK') return 'Cannot reach the server. Check your connection.';
  return error.message || fallback;
}

export const getErrorCode = (error) => error?.response?.data?.code;

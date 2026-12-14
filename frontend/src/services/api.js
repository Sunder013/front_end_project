// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import axios from "axios";
export const api = axios.create({
  baseURL: import.meta.env.VITE_OFFLINE_WORKSPACE === "true"
    ? "/api"
    : import.meta.env.VITE_API_URL || "/api",
  timeout: 15000,
});
let accessToken = null;
export function setToken(value) {
  accessToken = value;
}
api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});
export function messageOf(error) {
  if (typeof error?.response?.data?.detail === "string") {
    return error.response.data.detail;
  }
  if (error?.response?.status === 401) {
    return "Your session has expired. Sign out and sign in again.";
  }
  if (error?.isAxiosError && (!error.response || error.response.status >= 500)) {
    return "The monitoring service is unavailable. Check that it is running and retry.";
  }
  return error?.message || "The request could not be completed.";
}
export const get = (path) => api.get(path).then((r) => r.data);
export const post = (path, data = {}) =>
  api.post(path, data).then((r) => r.data);
export const patch = (path, data = {}) =>
  api.patch(path, data).then((r) => r.data);

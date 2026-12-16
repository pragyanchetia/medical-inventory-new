import axios, { AxiosError } from "axios";

export const server = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:4000/api/",
  withCredentials: true,
});

server.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    } else if (config.headers?.Authorization) {
      delete config.headers.Authorization;
    }
  }
  return config;
});

// Transparent startup retry: in Tauri desktop mode, the WebView can render ~300ms before
// the Node sidecar finishes binding 127.0.0.1:4000. Automatically retry network boot errors.
server.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config: any = error.config;
    const isNetworkBootError = !error.response && Boolean(config);

    if (isNetworkBootError) {
      config.__retryCount = config.__retryCount || 0;
      if (config.__retryCount < 12) {
        config.__retryCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 350));
        return server(config);
      }
    }

    return Promise.reject(error);
  }
);

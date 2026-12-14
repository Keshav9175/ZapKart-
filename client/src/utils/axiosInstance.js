import axios from "axios";

// One shared axios instance, so every API call uses the same base URL and settings.
const axiosInstance = axios.create({
    // import.meta.env reads Vite's .env variables. This becomes http://localhost:8080/api/v1
    baseURL: import.meta.env.VITE_API_URL,
});

// An interceptor runs before every request. This one attaches the login token, if we have one.
axiosInstance.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        // Same format the backend's auth middleware expects: "Bearer <token>"
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default axiosInstance;

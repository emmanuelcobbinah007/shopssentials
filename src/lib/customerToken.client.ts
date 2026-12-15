// Sends the saved sign-in token with this site's own API calls, so routes know the Customer.
import axios from "axios";

let installed = false;

export function sendTokenWithApiCalls() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  axios.interceptors.request.use((config) => {
    const token = window.localStorage.getItem("token");
    // Only this site's API: never to Paystack or another host.
    if (token && config.url?.startsWith("/api/") && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });
}

// Build-time settings, filled from the GitHub repository variables by the publish workflow.
export const config = {
  googleClientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID as string) || "",
  pickerApiKey: (import.meta.env.VITE_GOOGLE_PICKER_API_KEY as string) || "",
  projectNumber: (import.meta.env.VITE_GOOGLE_PROJECT_NUMBER as string) || "",
  authHelperUrl: ((import.meta.env.VITE_AUTH_HELPER_URL as string) || "").replace(/\/+$/, ""),
  appUrl: (import.meta.env.VITE_APP_URL as string) || "",
};

export const googleReady = () => Boolean(config.googleClientId);
export const pickerReady = () => Boolean(config.pickerApiKey && config.projectNumber);

export const SCOPES = "openid email profile https://www.googleapis.com/auth/drive.file";

export function appUrl(): string {
  if (config.appUrl) return config.appUrl;
  return location.origin + location.pathname;
}

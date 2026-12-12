/** Ending of the backend's session cookie: it has a prefix when deployed and none on the local stack. */
export const SESSION_COOKIE = "amplifygen3.session_token";
/** Address waiting for confirmation, shown on the "check your email" page. */
export const PENDING_EMAIL = "kf-pending-email";
/** Theme chosen for the app pages. */
export const THEME = "kf-theme";
/** Options of the cookies that remember a choice of the visitor. */
export const PREFERENCE = { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 } as const;

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const TOKEN_STORAGE_KEY = "eventmgmt_auth_token";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_STORAGE_KEY) || "");
  const [username, setUsername] = useState("");
  const [authReady, setAuthReady] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  const clearSession = useCallback(() => {
    setToken("");
    setUsername("");
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }, []);

  const clearLoginError = useCallback(() => {
    setLoginError(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setUsername("");
      setAuthReady(true);
      return;
    }
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    let cancelled = false;
    fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("session invalid");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setUsername(typeof data.username === "string" ? data.username : "");
      })
      .catch(() => {
        if (!cancelled) clearSession();
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, clearSession]);

  const login = useCallback(async (loginUsername, password) => {
    setLoginError(null);
    setLoginSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: loginUsername, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data.error === "string" ? data.error : "Login failed. Check your credentials.";
        throw new Error(message);
      }
      if (!data.token) throw new Error("Login failed. No token received.");
      setToken(data.token);
      setUsername(typeof data.username === "string" ? data.username : loginUsername);
      sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      return true;
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Login failed.");
      return false;
    } finally {
      setLoginSubmitting(false);
    }
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setLoginError(null);
  }, [clearSession]);

  const authFetch = useCallback(
    (url, options = {}) => {
      const headers = new Headers(options.headers || {});
      if (token) headers.set("Authorization", `Bearer ${token}`);
      return fetch(url, { ...options, headers }).then((res) => {
        if (res.status === 401) clearSession();
        return res;
      });
    },
    [token, clearSession],
  );

  const value = useMemo(
    () => ({
      token,
      username,
      authReady,
      canMutate: Boolean(token && username),
      login,
      logout,
      loginError,
      loginSubmitting,
      clearLoginError,
      authFetch,
    }),
    [token, username, authReady, login, logout, loginError, loginSubmitting, clearLoginError, authFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function AppAuthBar() {
  const {
    username,
    canMutate,
    authReady,
    login,
    logout,
    loginError,
    loginSubmitting,
    clearLoginError,
  } = useAuth();
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const loginDialogRef = useRef(null);

  const closeLoginModal = useCallback(() => {
    const d = loginDialogRef.current;
    if (d?.open) d.close();
    setLoginModalOpen(false);
    setLoginUsername("");
    setLoginPassword("");
    clearLoginError();
  }, [clearLoginError]);

  const openLoginModal = () => {
    clearLoginError();
    setLoginModalOpen(true);
  };

  useEffect(() => {
    if (!loginModalOpen) return;
    const openDialog = () => {
      const d = loginDialogRef.current;
      if (!d) return;
      try {
        if (!d.open) d.showModal();
      } catch (err) {
        console.warn("showModal failed:", err);
      }
    };
    openDialog();
    const id = requestAnimationFrame(openDialog);
    return () => cancelAnimationFrame(id);
  }, [loginModalOpen]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const ok = await login(loginUsername.trim(), loginPassword);
    if (ok) closeLoginModal();
  };

  if (!authReady) {
    return <div className="app-header-auth" aria-live="polite" />;
  }

  if (canMutate) {
    return (
      <div className="app-header-auth">
        <span className="app-header-auth__status">Logged in as {username}</span>
        <button type="button" className="ot-btn" onClick={logout}>
          Log out
        </button>
      </div>
    );
  }

  return (
    <div className="app-header-auth">
      <button type="button" className="ot-btn" onClick={openLoginModal}>
        Admin Login
      </button>

      <dialog
        ref={loginDialogRef}
        className="event-detail-dialog"
        aria-labelledby="admin-login-title"
        onClose={() => {
          setLoginModalOpen(false);
          setLoginUsername("");
          setLoginPassword("");
          clearLoginError();
        }}
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) closeLoginModal();
        }}
      >
        <div
          className="event-detail-dialog-panel app-auth-modal-panel"
          onClick={(ev) => ev.stopPropagation()}
        >
          {loginModalOpen ? (
            <>
              <h3 id="admin-login-title" className="event-detail-dialog-heading">
                Admin Login
              </h3>
              <p className="app-auth__modal-desc">
                Signing in lets you add, edit, and delete events, artists, and venues. Browsing
                and the yearly summary stay available without signing in.
              </p>
              <form
                id="admin-login-form"
                className="app-auth__modal-form"
                onSubmit={handleLoginSubmit}
              >
                <label className="app-auth__field">
                  <span className="app-auth__label">Username</span>
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    required
                  />
                </label>
                <label className="app-auth__field">
                  <span className="app-auth__label">Password</span>
                  <input
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                  />
                </label>
                {loginError ? (
                  <p className="ot-msg--error app-auth__error" role="alert">
                    {loginError}
                  </p>
                ) : null}
              </form>
              <div className="event-detail-dialog-footer event-detail-dialog-footer--split-actions">
                <div className="event-detail-dialog-footer-left">
                  <button
                    type="submit"
                    form="admin-login-form"
                    className="ot-btn"
                    disabled={loginSubmitting}
                  >
                    {loginSubmitting ? "Signing in…" : "Sign in"}
                  </button>
                </div>
                <div className="event-detail-dialog-footer-right">
                  <button type="button" className="ot-btn" onClick={closeLoginModal}>
                    Close
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </dialog>
    </div>
  );
}

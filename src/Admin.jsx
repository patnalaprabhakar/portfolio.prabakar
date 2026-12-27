import React, { useEffect, useRef, useState } from "react";
import {
  browserSessionPersistence,
  EmailAuthProvider,
  GoogleAuthProvider,
  getRedirectResult,
  inMemoryPersistence,
  linkWithCredential,
  linkWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
} from "firebase/auth";
import PortfolioSite from "./PortfolioSite.jsx";
import PasswordInput from "./PasswordInput.jsx";
import { defaultPortfolioContent } from "./portfolioContent.js";
import { firebaseAuth, firebaseConfigured, googleProvider } from "./firebaseClient.js";

const GOOGLE_REDIRECT_INTENT_KEY = "portfolio-admin-google-redirect-intent";

async function requestJson(url, options) {
  let response;
  try {
    response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
    });
  } catch {
    throw new Error(
      "Admin service could not be reached. Open the deployed Netlify site or start it with npm run dev (not Vite preview).",
    );
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Admin service returned an invalid response. Run the app with Netlify Dev.");
  }
  if (!response.ok) {
    throw new Error(result.error || `Request failed (${response.status}).`);
  }
  return result;
}

function authErrorMessage(error) {
  const code = error?.code;
  if (code === "auth/invalid-credential" || code === "auth/user-not-found" ||
    code === "auth/wrong-password" || code === "auth/invalid-login-credentials") {
    return "Email or password is incorrect.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Enable Google and Email/Password providers in Firebase Authentication.";
  }
  if (code === "auth/unauthorized-domain") {
    const host = typeof window !== "undefined" ? window.location.hostname : "prabhakar-patnala-portfolio.netlify.app";
    return `Authorize "${host}" in Firebase Console → Authentication → Settings → Authorized domains (project port-c13c3).`;
  }
  if (code === "auth/account-exists-with-different-credential") {
    return "This email already has an email/password account. Sign in with that password to connect Google.";
  }
  if (code === "auth/provider-already-linked") {
    return "This Firebase account already has that sign-in method linked.";
  }
  if (code === "auth/credential-already-in-use" || code === "auth/email-already-in-use") {
    return "This email/password credential is already linked to another Firebase account.";
  }
  if (code === "auth/popup-blocked") {
    return "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "The Google sign-in window closed before finishing. Retry, or continue with full-page sign-in below.";
  }
  if (code === "auth/cancelled-popup-request") {
    return "A Google sign-in window is already open. Finish or close it, then try again.";
  }
  if (code === "auth/weak-password") {
    return "Choose a stronger password for your Firebase account.";
  }
  if (code === "auth/invalid-email") {
    return "Enter a valid email address.";
  }
  if (code === "auth/too-many-requests") {
    return "Too many sign-in attempts. Wait a few minutes and try again.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error while contacting Firebase. Check your connection and try again.";
  }
  if (code === "auth/user-disabled") {
    return "This Firebase account is disabled.";
  }
  if (code === "auth/requires-recent-login") {
    return "Sign in again to complete this action.";
  }
  return error instanceof Error ? error.message : "Firebase sign-in could not be completed.";
}

async function completeFirebaseSignIn(user) {
  const idToken = await user.getIdToken(true);
  await requestJson("/.netlify/functions/admin-auth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  await signOut(firebaseAuth);
  window.location.assign("/admin");
}

function Admin() {
  const [status, setStatus] = useState("checking");
  const [content, setContent] = useState(defaultPortfolioContent);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [pendingGoogleCredential, setPendingGoogleCredential] = useState(null);
  const [authMode, setAuthMode] = useState("sign-in");
  const [linkPasswordReady, setLinkPasswordReady] = useState(false);
  const [googleRedirectAvailable, setGoogleRedirectAvailable] = useState(false);
  const emailInputRef = useRef(null);

  const changeAuthMode = (mode) => {
    setAuthMode(mode);
    setLinkPasswordReady(false);
    setPendingGoogleCredential(null);
    setError("");
    setNotice("");
  };

  useEffect(() => {
    let active = true;
    const initializeAdmin = async () => {
      try {
        let redirectIntent = null;
        try {
          redirectIntent = sessionStorage.getItem(GOOGLE_REDIRECT_INTENT_KEY);
        } catch {
          redirectIntent = null;
        }
        if (firebaseConfigured && firebaseAuth && redirectIntent) {
          const credential = await getRedirectResult(firebaseAuth);
          try {
            sessionStorage.removeItem(GOOGLE_REDIRECT_INTENT_KEY);
          } catch {
            // Ignore storage removal errors in restricted browser contexts.
          }
          if (!active) return;
          if (credential) {
            await completeFirebaseSignIn(credential.user);
            return;
          }
          setError("Google sign-in did not complete. Please try again.");
        }
        const session = await requestJson("/.netlify/functions/admin-auth");
        if (!active) return;
        if (!session.authenticated) {
          setStatus("signed-out");
          return;
        }
        setAdminEmail(session.email);
        try {
          const latest = await requestJson("/.netlify/functions/portfolio-content");
          if (!active) return;
          setContent(latest);
        } catch (contentErr) {
          if (!active) return;
          console.error("Could not load initial portfolio content:", contentErr);
        }
        setStatus("signed-in");
      } catch (requestError) {
        if (!active) return;
        setAuthMode("sign-in");
        setLinkPasswordReady(false);
        setPendingGoogleCredential(null);
        setPassword("");
        setError(authErrorMessage(requestError));
        setStatus("signed-out");
      }
    };
    initializeAdmin();
    return () => {
      active = false;
    };
  }, []);

  const beginFirebaseSignIn = async (startSignIn) => {
    if (!firebaseConfigured || !firebaseAuth) {
      setError("Firebase is not configured. Follow the Firebase setup steps in ADMIN_SETUP.md.");
      return;
    }
    setBusyAction("password");
    setError("");
    setNotice("");
    try {
      await setPersistence(firebaseAuth, inMemoryPersistence);
      const credential = await startSignIn();
      await completeFirebaseSignIn(credential.user);
    } catch (signInError) {
      if (firebaseAuth.currentUser) {
        try {
          await signOut(firebaseAuth);
        } catch {
          setError("Sign-in failed and the temporary Firebase session could not be cleared. Close this tab and try again.");
          setBusyAction("");
          return;
        }
      }
      setError(authErrorMessage(signInError));
    } finally {
      setBusyAction("");
    }
  };

  const handlePasswordSignIn = (event) => {
    event.preventDefault();
    return beginFirebaseSignIn(
      async () => {
        const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user);
          await signOut(firebaseAuth);
          throw new Error("Verify your admin email using the link Firebase sent, then sign in again.");
        }
        if (pendingGoogleCredential) {
          const signedInEmail = credential.user.email?.trim().toLowerCase() || "";
          const pendingEmail = email.trim().toLowerCase();
          if (signedInEmail && pendingEmail && signedInEmail === pendingEmail) {
            const linked = await linkWithCredential(credential.user, pendingGoogleCredential);
            setPendingGoogleCredential(null);
            return linked;
          }
          setPendingGoogleCredential(null);
        }
        return credential;
      },
    );
  };

  const handleGoogleSignIn = async () => {
    if (!firebaseConfigured || !firebaseAuth) {
      setError("Firebase is not configured. Follow the Firebase setup steps in ADMIN_SETUP.md.");
      return;
    }
    setBusyAction("google");
    setError("");
    setNotice("");
    try {
      await setPersistence(firebaseAuth, inMemoryPersistence);
      const credential = await signInWithPopup(firebaseAuth, googleProvider);
      await completeFirebaseSignIn(credential.user);
    } catch (signInError) {
      setError(authErrorMessage(signInError));
      if (signInError?.code === "auth/account-exists-with-different-credential") {
        const pending = GoogleAuthProvider.credentialFromError(signInError);
        if (pending) setPendingGoogleCredential(pending);
        if (typeof signInError.customData?.email === "string") {
          setEmail(signInError.customData.email);
        }
      }
      setGoogleRedirectAvailable(signInError?.code === "auth/popup-closed-by-user");
      setBusyAction("");
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    if (!firebaseConfigured || !firebaseAuth) return;
    setBusyAction("google-redirect");
    setError("");
    setGoogleRedirectAvailable(false);
    try {
      await setPersistence(firebaseAuth, browserSessionPersistence);
      try {
        sessionStorage.setItem(GOOGLE_REDIRECT_INTENT_KEY, "sign-in");
      } catch {
        // Proceed even if sessionStorage is unavailable.
      }
      await signInWithRedirect(firebaseAuth, googleProvider);
    } catch (redirectError) {
      try {
        sessionStorage.removeItem(GOOGLE_REDIRECT_INTENT_KEY);
      } catch {
        // Ignore storage errors.
      }
      setError(authErrorMessage(redirectError));
      setBusyAction("");
    }
  };

  const handleLinkPasswordSignIn = async (event) => {
    event.preventDefault();
    if (!firebaseConfigured || !firebaseAuth) {
      setError("Firebase is not configured. Follow the Firebase setup steps in ADMIN_SETUP.md.");
      return;
    }
    setBusyAction("link");
    setError("");
    setNotice("");
    try {
      await setPersistence(firebaseAuth, inMemoryPersistence);
      const credential = await signInWithPopup(firebaseAuth, googleProvider);
      const googleEmail = credential.user.email?.trim().toLowerCase() || "";
      if (googleEmail !== email.trim().toLowerCase()) {
        await signOut(firebaseAuth);
        throw new Error("Choose the same Google account entered for this linking step.");
      }
      setEmail(credential.user.email || email);
      setLinkPasswordReady(true);
      setNotice("Google account confirmed. Choose a password to finish linking.");
    } catch (signInError) {
      setError(authErrorMessage(signInError));
      setBusyAction("");
    }
  };

  const handleFinishPasswordLink = async (event) => {
    event.preventDefault();
    const user = firebaseAuth?.currentUser;
    if (
      !user ||
      user.email?.trim().toLowerCase() !== email.trim().toLowerCase() ||
      !user.providerData.some((provider) => provider.providerId === "google.com")
    ) {
      setError("Verify the Google account again before setting its password.");
      setLinkPasswordReady(false);
      return;
    }
    setBusyAction("link");
    setError("");
    setNotice("");
    try {
      const credential = EmailAuthProvider.credential(user.email, password);
      const linked = await linkWithCredential(user, credential);
      setLinkPasswordReady(false);
      await completeFirebaseSignIn(linked.user);
    } catch (linkError) {
      setError(authErrorMessage(linkError));
    } finally {
      setBusyAction("");
    }
  };

  const handleLinkGoogleSignIn = async (event) => {
    event.preventDefault();
    if (!firebaseConfigured || !firebaseAuth) {
      setError("Firebase is not configured. Follow the Firebase setup steps in ADMIN_SETUP.md.");
      return;
    }
    setBusyAction("link-google");
    setError("");
    setNotice("");
    try {
      await setPersistence(firebaseAuth, inMemoryPersistence);
      const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      if (!credential.user.emailVerified) {
        await sendEmailVerification(credential.user);
        await signOut(firebaseAuth);
        throw new Error("Verify your admin email using the link Firebase sent, then sign in again.");
      }
      const linked = await linkWithPopup(credential.user, googleProvider);
      await completeFirebaseSignIn(linked.user);
    } catch (linkError) {
      if (firebaseAuth.currentUser) {
        try {
          await signOut(firebaseAuth);
        } catch {
          setError("Sign-in failed and the temporary Firebase session could not be cleared. Close this tab and try again.");
          setBusyAction("");
          return;
        }
      }
      setError(authErrorMessage(linkError));
      setBusyAction("");
    }
  };

  const handleBackToSignIn = async () => {
    if (firebaseAuth?.currentUser) {
      try {
        await signOut(firebaseAuth);
      } catch {
        setError("Could not clear the temporary Firebase session. Close this tab and try again.");
        return;
      }
    }
    setLinkPasswordReady(false);
    setPendingGoogleCredential(null);
    changeAuthMode("sign-in");
  };

  const handlePasswordReset = async (event) => {
    event.preventDefault();
    if (!firebaseConfigured || !firebaseAuth) {
      setError("Firebase is not configured. Follow the Firebase setup steps in ADMIN_SETUP.md.");
      return;
    }
    setBusyAction("reset");
    setError("");
    setNotice("");
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim());
      setNotice("If this email belongs to an account, Firebase will send a password reset link.");
    } catch (resetError) {
      if (resetError?.code === "auth/invalid-email") {
        setError("Enter a valid email address.");
      } else if (
        resetError?.code === "auth/user-not-found" ||
        resetError?.code === "auth/invalid-credential"
      ) {
        setNotice("If this email belongs to an account, Firebase will send a password reset link.");
      } else {
        setError(authErrorMessage(resetError));
      }
    } finally {
      setBusyAction("");
    }
  };

  const handleAdminPasswordChange = async ({ currentPassword, newPassword }) => {
    if (!firebaseConfigured || !firebaseAuth) {
      throw new Error("Firebase is not configured.");
    }
    const accountEmail = adminEmail?.trim();
    if (!accountEmail) throw new Error("The admin account email is not available.");
    try {
      await setPersistence(firebaseAuth, inMemoryPersistence);
      const credential = await signInWithEmailAndPassword(firebaseAuth, accountEmail, currentPassword);
      if (!credential.user.emailVerified) {
        throw new Error("Verify the admin email before changing its password.");
      }
      await updatePassword(credential.user, newPassword);
      return "Password updated successfully.";
    } catch (changeError) {
      if (changeError?.code === "auth/invalid-credential" || changeError?.code === "auth/wrong-password") {
        throw new Error("The current password is incorrect. This option requires email/password sign-in to be linked to the admin account.");
      }
      if (changeError?.code === "auth/weak-password") {
        throw new Error("Choose a stronger password (at least 6 characters).");
      }
      throw new Error(authErrorMessage(changeError));
    } finally {
      if (firebaseAuth.currentUser) await signOut(firebaseAuth).catch(() => {});
    }
  };

  if (status === "signed-in") {
    return (
      <PortfolioSite
        isAdmin={true}
        initialContent={content}
        onChangePassword={handleAdminPasswordChange}
        onSignedOut={() => setStatus("signed-out")}
      />
    );
  }

  return (
    <main className="admin-page">
      <header className="site-header admin-pill-header">
        <a className="wordmark" href="/">PRABHAKAR<span>.</span></a>
        <a href="/" className="admin-back-link">← VIEW PORTFOLIO</a>
      </header>

      {status === "checking" && (
        <div className="admin-panel admin-message-panel">
          <div className="admin-badge-row">
            <div className="cc-icon-badge" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                <line x1="6" y1="4" x2="6" y2="20" />
                <circle cx="6" cy="9" r="2" fill="#00b87a" />
                <line x1="12" y1="4" x2="12" y2="20" />
                <circle cx="12" cy="15" r="2" fill="#00b87a" />
                <line x1="18" y1="4" x2="18" y2="20" />
                <circle cx="18" cy="11" r="2" fill="#00b87a" />
              </svg>
            </div>
            <div>
              <p className="admin-eyebrow">COMMAND CENTER</p>
              <h1>Checking session<span>.</span></h1>
            </div>
          </div>
        </div>
      )}

      {status === "signed-out" && (
        <section className="admin-panel admin-login-panel">
          <div className="admin-badge-row">
            <div className="cc-icon-badge" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                <line x1="6" y1="4" x2="6" y2="20" />
                <circle cx="6" cy="9" r="2" fill="#00b87a" />
                <line x1="12" y1="4" x2="12" y2="20" />
                <circle cx="12" cy="15" r="2" fill="#00b87a" />
                <line x1="18" y1="4" x2="18" y2="20" />
                <circle cx="18" cy="11" r="2" fill="#00b87a" />
              </svg>
            </div>
            <div>
              <h2 className="admin-card-title">Command Center</h2>
              <p className="cc-subtitle">GLOBAL PORTFOLIO LOGIC</p>
            </div>
          </div>

          <p className="admin-intro">
            Sign in with the Firebase account authorized to manage this portfolio.
          </p>

          {error && <p className="cc-error" role="alert">{error}</p>}
          {notice && <p className="admin-success" role="status">{notice}</p>}
          {!firebaseConfigured && (
            <p className="cc-error" role="alert">
              Firebase is not configured. Add the web app settings and Firebase project ID to the ignored `.env` file.
            </p>
          )}

          {authMode === "sign-in" && (
            <>
              <form className="admin-form firebase-admin-form" onSubmit={handlePasswordSignIn}>
                <label>
                  ADMIN EMAIL
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="username"
                    required
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  />
                </label>
                <label>
                  PASSWORD
                  <PasswordInput
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  />
                </label>
                <button
                  type="submit"
                  className="admin-submit-btn"
                  disabled={!firebaseConfigured || Boolean(busyAction)}
                >
                  {busyAction === "password" ? "SIGNING IN..." : "SIGN IN WITH EMAIL"}
                  <span aria-hidden="true">↗</span>
                </button>
                <button
                  type="button"
                  className="admin-forgot-link"
                  onClick={() => changeAuthMode("reset")}
                  disabled={!firebaseConfigured || Boolean(busyAction)}
                >
                  Forgot password?
                </button>
              </form>

              <div className="admin-auth-divider"><span>OR</span></div>
              <button
                type="button"
                className="admin-google-signin"
                onClick={handleGoogleSignIn}
                disabled={!firebaseConfigured || Boolean(busyAction)}
              >
                <span aria-hidden="true">G</span>
                {busyAction === "google" ? "Connecting to Google..." : "Register / sign in with Google"}
              </button>
              {googleRedirectAvailable && (
                <button
                  type="button"
                  className="admin-link-password"
                  onClick={handleGoogleRedirectSignIn}
                  disabled={Boolean(busyAction)}
                >
                  {busyAction === "google-redirect" ? "OPENING GOOGLE..." : "Continue with full-page Google sign-in"}
                </button>
              )}

              <details className="admin-auth-options">
                <summary>Set up both sign-in methods</summary>
                <div className="admin-auth-options-content">
                  <p>Only use these options if both methods should access the same Firebase account.</p>
                  <button
                    type="button"
                    className="admin-link-password"
                    onClick={() => changeAuthMode("link-password")}
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  >
                    Add email/password to a Google account
                  </button>
                  <button
                    type="button"
                    className="admin-link-password"
                    onClick={() => changeAuthMode("link-google")}
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  >
                    Add Google to an email/password account
                  </button>
                </div>
              </details>
            </>
          )}

          {authMode === "reset" && (
            <>
              <p className="admin-intro">Enter the email for your Firebase admin account and we’ll send a secure reset link.</p>
              <form className="admin-form firebase-admin-form" onSubmit={handlePasswordReset}>
                <label>
                  ACCOUNT EMAIL
                  <input
                    ref={emailInputRef}
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="username"
                    required
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  />
                </label>
                <button
                  type="submit"
                  className="admin-submit-btn"
                  disabled={!firebaseConfigured || Boolean(busyAction)}
                >
                  {busyAction === "reset" ? "SENDING RESET LINK..." : "SEND PASSWORD RESET LINK"}
                </button>
              </form>
              <button type="button" className="admin-auth-back" onClick={() => changeAuthMode("sign-in")}>
                Back to sign in
              </button>
            </>
          )}

          {authMode === "link-password" && (
            <>
              <p className="admin-intro">
                {linkPasswordReady
                  ? "Google account confirmed. Choose a password to enable email sign-in."
                  : "Enter the Google account email, then verify that same account to add email/password sign-in."}
              </p>
              <form
                className="admin-form firebase-admin-form"
                onSubmit={linkPasswordReady ? handleFinishPasswordLink : handleLinkPasswordSignIn}
              >
                <label>
                  GOOGLE ACCOUNT EMAIL
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="username"
                    required
                    readOnly={linkPasswordReady}
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  />
                </label>
                {linkPasswordReady && (
                  <label>
                    NEW PASSWORD
                    <PasswordInput
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                      required
                      disabled={!firebaseConfigured || Boolean(busyAction)}
                    />
                  </label>
                )}
                <button
                  type="submit"
                  className="admin-submit-btn"
                  disabled={!firebaseConfigured || Boolean(busyAction)}
                >
                  {busyAction === "link"
                    ? linkPasswordReady ? "SETTING PASSWORD..." : "CONNECTING TO GOOGLE..."
                    : linkPasswordReady ? "SET PASSWORD AND FINISH" : "CONTINUE WITH GOOGLE"}
                </button>
              </form>
              <button type="button" className="admin-auth-back" onClick={handleBackToSignIn}>
                Back to sign in
              </button>
            </>
          )}

          {authMode === "link-google" && (
            <>
              <p className="admin-intro">Add Google sign-in to your existing email/password account.</p>
              <form className="admin-form firebase-admin-form" onSubmit={handleLinkGoogleSignIn}>
                <label>
                  ACCOUNT EMAIL
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="username"
                    required
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  />
                </label>
                <label>
                  PASSWORD
                  <PasswordInput
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                    disabled={!firebaseConfigured || Boolean(busyAction)}
                  />
                </label>
                <button
                  type="submit"
                  className="admin-submit-btn"
                  disabled={!firebaseConfigured || Boolean(busyAction)}
                >
                  {busyAction === "link-google" ? "CONNECTING TO GOOGLE..." : "VERIFY ACCOUNT AND LINK GOOGLE"}
                </button>
              </form>
              <button type="button" className="admin-auth-back" onClick={handleBackToSignIn}>
                Back to sign in
              </button>
            </>
          )}

          <p className="admin-secure-note">
            Firebase Authentication · Admin access restricted to the configured admin email
          </p>
          <p className="admin-registration-note">
            First Google sign-in creates the Firebase account automatically. Only the configured admin email can access this portfolio. Email/password accounts must already exist in Firebase Authentication.
          </p>
        </section>
      )}
    </main>
  );
}

export default Admin;

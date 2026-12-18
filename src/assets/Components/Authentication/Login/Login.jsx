import {
  GoogleAuthProvider,
  OAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  setPersistence,
  signOut,
  browserLocalPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import "./Login.css";
import { auth } from "../../../../config/firebase";
import { useUser } from "../../../../context/UserContext";
import LanguageSelector from "../../../../components/LanguageSelector";
import { getRoleHomePath } from "../../../../utils/accountRouting";
import { useTheme } from "../../../../context/useTheme";

function getPostLoginPath(search, user) {
    const redirect = new URLSearchParams(search).get("redirect");
    if (!redirect) return getRoleHomePath(user) || "/account/unavailable";
    if (!redirect.startsWith("/") || redirect.startsWith("//") || redirect.includes("\\")) {
        return "/";
    }

    try {
        const destination = new URL(redirect, window.location.origin);
        if (destination.origin !== window.location.origin || destination.pathname === "/login") {
            return "/";
        }
        return `${destination.pathname}${destination.search}${destination.hash}`;
    } catch {
        return "/";
    }
}

function getAuthErrorMessage(error, t) {
    const code = error?.code || error?.message?.match(/auth\/[a-z-]+/)?.[0] || "";
    if (
        code.includes("user-not-found") ||
        code.includes("wrong-password") ||
        code.includes("invalid-credential")
    ) {
        return {
            message: t("auth.errorInvalidCredentials", "Invalid email or password."),
            invalidCredentials: true,
        };
    }
    if (code.includes("too-many-requests")) {
        return {
            message: t("auth.errorRateLimited", "Too many attempts. Please wait a few minutes before trying again."),
            invalidCredentials: false,
        };
    }
    if (code.includes("network-request-failed")) {
        return {
            message: t("auth.errorNetwork", "Unable to connect. Check your internet connection and try again."),
            invalidCredentials: false,
        };
    }
    if (code.includes("popup-closed-by-user")) {
        return {
            message: t("auth.popupCancelled", "Sign-in was cancelled."),
            invalidCredentials: false,
        };
    }
    if (code.includes("popup-blocked")) {
        return {
            message: t("auth.popupBlocked", "Your browser blocked the sign-in window. Allow pop-ups and try again."),
            invalidCredentials: false,
        };
    }
    if (code.includes("account-exists-with-different-credential")) {
        return {
            message: t("auth.providerConflict", "Unable to sign in with this provider. Try email and password or reset your password."),
            invalidCredentials: false,
        };
    }
    return {
        message: t("auth.errorGeneral", "Something went wrong. Please try again."),
        invalidCredentials: false,
    };
}

function blockedAccountMessage(status, t) {
    if (status === "SUSPENDED") {
        return t("auth.accountSuspended", "This account is suspended. Contact support for assistance.");
    }
    return "";
}

function Login() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const { theme, toggleTheme } = useTheme();

    const [show, setShow] = useState(false);
    const [check, setcheck] = useState(false);
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState("");
    const [errorMessage, setErrorMessage] = useState("");
    const [successMessage, setSuccessMessage] = useState(() => location.state?.message || "");
    const [invalidCredentials, setInvalidCredentials] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const [pendingVerificationUser, setPendingVerificationUser] = useState(null);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [activeProvider, setActiveProvider] = useState("");
    const { currentUser, setCurrentUser } = useUser();
    const googleProvider = useMemo(() => new GoogleAuthProvider(), []);
    const microsoftProvider = useMemo(() => new OAuthProvider("microsoft.com"), []);
    const isMounted = useRef(false);
    const isSubmitting = useRef(false);

    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    useEffect(() => {
        document.title = t("auth.loginTitle", "Log in | TalentForge");
        return () => {
            document.title = "TalentForge";
        };
    }, [t]);

    useEffect(() => {
        if (location.state?.message) {
            navigate(`${location.pathname}${location.search}`, {
                replace: true,
                state: null,
            });
        }
    }, [location.pathname, location.search, location.state, navigate]);

    useEffect(() => {
        if (
            currentUser?.emailVerified &&
            !blockedAccountMessage(currentUser.accountStatus, t)
        ) {
            const home = getRoleHomePath(currentUser);
            const destination = home && getPostLoginPath(location.search, currentUser);
            const currentPath = `${location.pathname}${location.search}${location.hash}`;
            if (destination && destination !== currentPath) {
                navigate(destination, { replace: true });
            }
        }
    }, [currentUser, location.hash, location.pathname, location.search, navigate, t]);

    useEffect(() => {
        if (resendCooldown <= 0) return undefined;
        const timer = window.setTimeout(
            () => setResendCooldown((remaining) => Math.max(remaining - 1, 0)),
            1000,
        );
        return () => window.clearTimeout(timer);
    }, [resendCooldown]);

    function beginRequest() {
        if (isSubmitting.current) return false;
        isSubmitting.current = true;
        setLoading(true);
        setErrorMessage("");
        setSuccessMessage("");
        setInvalidCredentials(false);
        return true;
    }

    function finishRequest() {
        isSubmitting.current = false;
        if (isMounted.current) setLoading(false);
    }

    function setAuthError(error) {
        const result = getAuthErrorMessage(error, t);
        setErrorMessage(result.message);
        setInvalidCredentials(result.invalidCredentials);
    }

    async function rejectUnverifiedUser(user) {
        if (isMounted.current) {
            setPendingVerificationUser(user);
            setErrorMessage(
                t("auth.emailVerificationRequired", "Verify your email before logging in. Use the button below to resend the verification email."),
            );
            setCurrentUser(null);
        }
        await signOut(auth);
    }

    async function getActiveAccountUser(user) {
        if (!isMounted.current) return null;
        const account = await setCurrentUser(user);
        if (!isMounted.current) return null;
        if (!account?.role) {
            throw new Error("Your TalentForge account role is not available yet.");
        }
        const blockedMessage = blockedAccountMessage(account.status, t);

        if (blockedMessage) {
            await signOut(auth);
            if (isMounted.current) {
                setCurrentUser(null);
                setErrorMessage(blockedMessage);
            }
            return null;
        }

        return account;
    }

    async function applyPersistence() {
        await setPersistence(
            auth,
            check ? browserLocalPersistence : browserSessionPersistence,
        );
    }

    async function signInWithProvider(provider) {
        if (!beginRequest()) return;
        setActiveProvider(provider.providerId || "");
        try {
            await applyPersistence();

            const result = await signInWithPopup(auth, provider);
            const user = result.user;

            if (!user.emailVerified) {
                await rejectUnverifiedUser(user);
                return;
            }

            const account = await getActiveAccountUser(user);
            if (!account) return;

            if (isMounted.current) {
                navigate(getPostLoginPath(location.search, account), { replace: true });
            }
        } catch (error) {
            if (isMounted.current) setAuthError(error);
        }
        finally {
            if (isMounted.current) setActiveProvider("");
            finishRequest();
        }
    }

    async function resendVerificationEmail() {
        if (!pendingVerificationUser || resendCooldown > 0 || !beginRequest()) return;
        try {
            await sendEmailVerification(pendingVerificationUser);
            if (isMounted.current) {
                setSuccessMessage(t("auth.verificationResent", "If this account is eligible, a verification email has been sent."));
                setResendCooldown(60);
            }
        } catch (error) {
            if (isMounted.current) {
                setAuthError(error);
                if (error?.code?.includes("too-many-requests")) setResendCooldown(60);
            }
        } finally {
            finishRequest();
        }
    }

    async function handleForgotPassword() {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail) {
            setErrorMessage(t("auth.enterEmailForReset", "Enter your email address first."));
            return;
        }
        if (!beginRequest()) return;

        try {
            await sendPasswordResetEmail(auth, cleanEmail);
            if (isMounted.current) {
                setSuccessMessage(t("auth.passwordResetGeneric", "If an account exists for this email, password reset instructions will be sent."));
            }
        } catch (error) {
            if (isMounted.current) {
                if (error?.code?.includes("user-not-found")) {
                    setSuccessMessage(t("auth.passwordResetGeneric", "If an account exists for this email, password reset instructions will be sent."));
                } else {
                    setAuthError(error);
                }
            }
        } finally {
            finishRequest();
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const email = String(formData.get("email") || "").trim().toLowerCase();
        const password = String(formData.get("password") || "");

        if (!beginRequest()) return;

        try {
            await applyPersistence();

            const result = await signInWithEmailAndPassword(auth, email, password);
            const user = result.user;
            if (!user.emailVerified) {
                await rejectUnverifiedUser(user);
                return;
            }

            const authenticatedUser = await getActiveAccountUser(user);
            if (!authenticatedUser) return;

            if (isMounted.current) {
                navigate(getPostLoginPath(location.search, authenticatedUser), { replace: true });
            }
        } catch (error) {
            if (isMounted.current) setAuthError(error);
        } finally {
            finishRequest();
        }
    }

    return (
        <main className="login-page" data-theme={theme}>
            <section className="brand-card" aria-label="TalentForge">
                <div className="brand-content">
                    <div className="brand-logo">
                        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
                        <span>TalentForge</span>
                    </div>

                    <div className="brand-message">
                        <h1>Verified Skills.<br />Real Proof.</h1>
                        <p>Where students build, mentors verify, and recruiters hire with confidence.</p>
                    </div>

                    <div className="proof-dossier" aria-label="Verified proof dossier example">
                        <div className="dossier-label">
                            <i className="bi bi-patch-check-fill" aria-hidden="true"></i>
                            <span>Verified Proof Dossier</span>
                        </div>
                        <h2>Distributed Queue Engine</h2>
                        <div className="technology-tags">
                            <span>React</span>
                            <span>MySQL</span>
                        </div>
                        <div className="repository-details">
                            <i className="bi bi-github" aria-hidden="true"></i>
                            <span className="commit-check">✓</span>
                            <span>48 Commits</span>
                            <span className="detail-separator">•</span>
                            <span>Repo Verified</span>
                            <span className="detail-separator">•</span>
                            <span>4 Contributors</span>
                        </div>
                        <div className="mentor-verification">
                            <i className="bi bi-patch-check-fill" aria-hidden="true"></i>
                            <span>Mentor Verified</span>
                            <span>•</span>
                            <span>Viva Passed</span>
                        </div>
                        <p className="dossier-role">Role: Lead Developer <span>•</span> Faculty Signed: Prof. A. Sharma</p>
                    </div>

                    <ul className="brand-features">
                        <li><i className="bi bi-terminal" aria-hidden="true"></i><span>Students build verified projects</span></li>
                        <li><i className="bi bi-shield-check" aria-hidden="true"></i><span>Mentors co-sign real skills</span></li>
                        <li><i className="bi bi-briefcase" aria-hidden="true"></i><span>Recruiters hire with proof</span></li>
                    </ul>
                </div>
            </section>

            <section className="login-box" aria-label="Log in to TalentForge">
                <div className="mobile-brand-header">
                    <div className="mobile-brand-logo">
                        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="TalentForge Logo" />
                        <span>TalentForge</span>
                    </div>
                    <div className="login-header-actions">
                        <button type="button" className="login-theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} aria-pressed={theme === "light"}>
                            <i className={`bi ${theme === "dark" ? "bi-sun" : "bi-moon-stars"}`} aria-hidden="true"></i>
                            <span>{theme === "dark" ? "Light" : "Dark"}</span>
                        </button>
                        <LanguageSelector />
                    </div>
                </div>

                <div className="desktop-lang-wrapper">
                    <button type="button" className="login-theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} aria-pressed={theme === "light"}>
                        <i className={`bi ${theme === "dark" ? "bi-sun" : "bi-moon-stars"}`} aria-hidden="true"></i>
                        <span>{theme === "dark" ? "Light" : "Dark"}</span>
                    </button>
                    <LanguageSelector />
                </div>

                <div className="head">
                    <h1>{t("auth.welcomeBack", "Welcome back")}</h1>
                    <p>{t("auth.loginSubtitle", "Log in to continue to TalentForge")}</p>
                </div>

                <div className="input">
                    <form className="form-sign" onSubmit={handleSubmit}>
                        {errorMessage && (
                            <div id="login-error" className="login-error" role="alert">
                                {errorMessage}
                            </div>
                        )}
                        {successMessage && (
                            <div className="login-success" role="status" aria-live="polite">
                                {successMessage}
                            </div>
                        )}

                        <div className="form-group">
                            <label htmlFor="login-email">{t("auth.emailLabel", "Email Address")}</label>
                            <div className="input-wrapper">
                                <i className="bi bi-envelope input-icon" aria-hidden="true"></i>
                                <input
                                    id="login-email"
                                    name="email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    placeholder={t("auth.emailPlaceholder", "Enter your college email")}
                                    required
                                    disabled={loading}
                                    aria-invalid={invalidCredentials}
                                    aria-describedby={errorMessage ? "login-error" : undefined}
                                    onChange={(event) => {
                                        setEmail(event.target.value);
                                        setErrorMessage("");
                                        setSuccessMessage("");
                                        setInvalidCredentials(false);
                                    }}
                                />
                            </div>
                        </div>

                        <div className="form-group">
                            <label htmlFor="login-password">{t("auth.passwordLabel", "Password")}</label>
                            <div className="input-wrapper">
                                <i className="bi bi-lock input-icon" aria-hidden="true"></i>
                                <input
                                    id="login-password"
                                    name="password"
                                    type={show ? "text" : "password"}
                                    autoComplete="current-password"
                                    placeholder={t("auth.passwordPlaceholder", "Enter your password")}
                                    required
                                    disabled={loading}
                                    aria-invalid={invalidCredentials}
                                    aria-describedby={errorMessage ? "login-error" : undefined}
                                    onChange={() => {
                                        setErrorMessage("");
                                        setSuccessMessage("");
                                        setInvalidCredentials(false);
                                    }}
                                    onKeyDown={(event) => setCapsLockOn(event.getModifierState("CapsLock"))}
                                    onKeyUp={(event) => setCapsLockOn(event.getModifierState("CapsLock"))}
                                />
                                <button
                                    type="button"
                                    className="toggle-password-btn"
                                    onClick={() => setShow(!show)}
                                    disabled={loading}
                                    aria-label={show ? "Hide password" : "Show password"}
                                >
                                    <i className={show ? "bi bi-eye" : "bi bi-eye-slash"}></i>
                                </button>
                            </div>
                            {capsLockOn && (
                                <span className="caps-lock-warning" role="status">
                                    {t("auth.capsLockOn", "Caps Lock is on.")}
                                </span>
                            )}
                        </div>

                        <div className="form-options-row">
                            <label className="remember-label">
                                <input
                                    type="checkbox"
                                    className="checkbox-input"
                                    checked={check}
                                    disabled={loading}
                                    onChange={() => setcheck(!check)}
                                />
                                <span>{t("auth.rememberMe", "Remember me")}</span>
                            </label>

                            <button
                                type="button"
                                className="forgot-password-btn"
                                onClick={handleForgotPassword}
                                disabled={loading}
                            >
                                {t("auth.forgotPassword", "Forgot Password?")}
                            </button>
                        </div>

                        <button type="submit" className="btn-submit" disabled={loading}>
                            {loading ? t("auth.loggingIn", "Logging in...") : t("auth.loginButton", "Login")}
                        </button>

                        {pendingVerificationUser && (
                            <button
                                type="button"
                                className="resend-verification-btn"
                                onClick={resendVerificationEmail}
                                disabled={loading || resendCooldown > 0}
                            >
                                {resendCooldown > 0
                                    ? t("auth.resendVerificationCooldown", `Resend verification in ${resendCooldown}s`)
                                    : t("auth.resendVerification", "Resend verification email")}
                            </button>
                        )}

                        <div className="divider">
                            <span>{t("auth.orContinueWith", "or continue with")}</span>
                        </div>

                        <button
                            type="button"
                            className="google"
                            onClick={() => signInWithProvider(googleProvider)}
                            disabled={loading}
                        >
                            <i className="bi bi-google"></i>
                            {activeProvider === "google.com"
                                ? t("auth.signingIn", "Signing in...")
                                : t("auth.googleButtonLabel", "Google")}
                        </button>

                        <button
                            type="button"
                            className="microsoft"
                            onClick={() => signInWithProvider(microsoftProvider)}
                            disabled={loading}
                        >
                            {activeProvider === "microsoft.com"
                                ? t("auth.signingIn", "Signing in...")
                                : t("auth.microsoftButtonLabel", "Microsoft")}
                        </button>

                        <p className="signup">
                            {t("auth.noAccount", "Don't have an account?")}{" "}
                            <button
                                type="button"
                                disabled={loading}
                                onClick={() => navigate("/signup")}
                            >
                                {t("auth.signUpLink", "Sign up")}
                            </button>
                        </p>

                        <div className="login-legal" aria-label="Privacy Policy, Terms, and Help">
                            <span>Privacy Policy</span>
                            <span aria-hidden="true">•</span>
                            <span>Terms</span>
                            <span aria-hidden="true">•</span>
                            <span>Help</span>
                        </div>
                    </form>
                </div>
            </section>
        </main>
    );
}

export default Login;

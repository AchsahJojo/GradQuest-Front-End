// src/screens/OAuthScreen.js
import * as React from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Image,
  Platform,
  TextInput,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { FontAwesome } from "@expo/vector-icons";
import { WebView } from "react-native-webview";
import API from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { resolveHomeRoute } from "../lib/homeRoute";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readError(data, fallback) {
  if (!data || typeof data !== "object") return fallback;
  return data.error || data.message || data.detail || fallback;
}

const PALETTE = {
  white: "#FFFFFF",
  blueDark: "#053F7C",
  blue: "#0061A8",
  blueSoft: "#E5F3FF",
  grayText: "#6B7280",
  gold: "#FFC727",
};

// Decide if /api/me response looks logged-in
const looksAuthenticated = (me) => {
  if (!me) return false;

  if (me.authenticated === true) return true;
  if (me.authenticated === false) return false;

  if (me.name || me.login || me.email || me.username) return true;

  return false;
};

export default function OAuthScreen() {
  const navigation = useNavigation();

  const { me, setMe, refresh } = useAuth();
  const [loading, setLoading] = React.useState(false);
  const [loginError, setLoginError] = React.useState(null);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [emailLoading, setEmailLoading] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [emailFocused, setEmailFocused] = React.useState(false);
  const [passwordFocused, setPasswordFocused] = React.useState(false);

  const [showWeb, setShowWeb] = React.useState(false);
  const [loginUrl, setLoginUrl] = React.useState(null);
  const [webKey, setWebKey] = React.useState(0);

  // Providers registered on the API (GitHub always expected in prod; Discord optional)
  const [providers, setProviders] = React.useState(["github", "discord"]);

  // Track which provider the user chose ("github" | "discord" | null)
  const [currentProvider, setCurrentProvider] = React.useState(null);

  // Prevent double-navigation loops
  const didRedirectRef = React.useRef(false);

  // Load /api/me into the shared auth state (WEB only is reliable for cookies)
  const loadMe = refresh;

  // Discover which OAuth providers the API actually registered (no secrets).
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(API.AUTH_PROVIDERS, { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data?.providers)
          ? data.providers.map((p) => String(p).toLowerCase())
          : null;
        if (!cancelled && list && list.length > 0) {
          setProviders(list);
        }
      } catch (e) {
        // Keep default buttons if the probe fails (offline / older API).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Surface ?login=failed from the backend OAuth failure redirect (web).
  React.useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    try {
      const params = new URLSearchParams(window.location.search || "");
      if (params.get("login") === "failed") {
        setLoginError("Sign-in failed. Try again, or use another provider.");
      }
    } catch (e) {
      // ignore
    }
  }, []);

  const isAuthed = looksAuthenticated(me);
  const avatarUri =
    me?.avatarUrl || me?.avatar_url || me?.picture || me?.avatar || null;

  const providerLabel =
    currentProvider === "github"
      ? "GitHub"
      : currentProvider === "discord"
      ? "Discord"
      : currentProvider === "dev"
      ? "a dev test account"
      : currentProvider === "local"
      ? "email"
      : "your account";

  // New users go to intake, returning users to Tabs -> Dashboard
  const goToDashboardTabs = React.useCallback(async () => {
    didRedirectRef.current = true;
    const route = await resolveHomeRoute();
    navigation.reset({ index: 0, routes: [route] });
  }, [navigation]);

  // ✅ Auto-redirect after login is confirmed (no button required)
  React.useEffect(() => {
    if (didRedirectRef.current) return;

    // Only redirect after we are authenticated AND we are not inside the WebView anymore
    if (isAuthed && !showWeb) {
      goToDashboardTabs();
    }
  }, [isAuthed, showWeb, goToDashboardTabs]);

  const onContinue = React.useCallback(async () => {
    // Tutorial gating comes from GET /api/me (tutorialSeen / justCreated),
    // not from clearing browser storage on continue.
    goToDashboardTabs();
  }, [goToDashboardTabs]);

  // Start login: platform-specific behavior
  const startLogin = React.useCallback(
    async (provider) => {
      const base = provider === "github" ? API.LOGIN_GITHUB : API.LOGIN_DISCORD;

      // Remember which provider we are trying to use NOW
      setCurrentProvider(provider);

      // Reset redirect guard + any previous auth state
      didRedirectRef.current = false;
      setMe({ authenticated: false });
      setShowWeb(false);

      // Always log out the backend session before starting a new OAuth login
      try {
        await fetch(API.LOGOUT, {
          method: "POST",
          credentials: "include",
        });
      } catch (e) {
        console.warn("OAuthScreen: LOGOUT before login failed (ignored)", e);
      }

      // WEB: navigate in the same tab so OAuth returns here (not a new tab).
      // Backend success redirect (see GradQuest-Back-End PR #25) sends the browser
      // back to the frontend; LoadingScreen + AuthContext then pick up the session.
      if (Platform.OS === "web") {
        setLoading(true);
        if (typeof window !== "undefined" && window.location?.assign) {
          window.location.assign(base);
        } else if (typeof window !== "undefined") {
          window.location.href = base;
        }
        return;
      }

      // NATIVE: use WebView inside the app
      setLoginUrl(base);
      setShowWeb(true);
      setWebKey((k) => k + 1);
    },
    [setMe]
  );

  const startDevLogin = React.useCallback(async () => {
    setCurrentProvider("dev");
    didRedirectRef.current = false;
    setLoading(true);
    try {
      const res = await fetch(`${API.DEV_LOGIN}?as=tester`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        console.warn("OAuthScreen: dev login failed", res.status);
        return;
      }
      await loadMe();
    } catch (e) {
      console.warn("OAuthScreen: dev login error", e);
    } finally {
      setLoading(false);
    }
  }, [loadMe]);

  const onEmailLogin = React.useCallback(async () => {
    setLoginError(null);
    if (!email.trim() || !EMAIL_RE.test(email.trim()) || !password) {
      setLoginError("Enter your email and password.");
      return;
    }
    setEmailLoading(true);
    didRedirectRef.current = false;
    try {
      const res = await fetch(API.AUTH_LOGIN, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(readError(data, "Invalid email or password"));
        return;
      }
      setMe(data);
      setCurrentProvider("local");
    } catch (e) {
      setLoginError("Could not reach the server. Try again.");
    } finally {
      setEmailLoading(false);
    }
  }, [email, password, setMe]);

  // Native WebView navigation handler
  const onWebNav = React.useCallback((navState) => {
    const url = navState?.url || "";

    // When backend redirects to /oauth2/final, the WebView is now on your server.
    // At that moment, injectedJavaScript will call /api/me *inside the WebView*
    // (where cookies definitely exist) and send the result back via postMessage.
    if (url.startsWith(API.OAUTH_FINAL)) {
      setLoading(true);
      // Do NOT close the WebView here; wait for the onMessage handler to receive /api/me.
    }
  }, []);

  return (
    <SafeAreaView style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ width: 40 }} />
        <Text style={styles.headerTitle}>Sign in</Text>
        <Image
          source={require("../../assets/gradquest_logo.png")}
          style={styles.logo}
        />
      </View>

      <View style={styles.headerAccent} />

      <View
        style={[
          styles.content,
          !isAuthed && !showWeb && styles.contentSignedOut,
        ]}
      >
        {/* If NOT authenticated and not inside WebView, show sign-in form */}
        {!isAuthed && !showWeb && (
          <ScrollView
            contentContainerStyle={styles.signedOutContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.signInCard}>
              <Image
                source={require("../../assets/gradquest_logo.png")}
                style={styles.cardBrandLogo}
                accessibilityLabel="GradQuest"
              />
              <Text style={styles.welcomeTitle}>Welcome back</Text>
              <Text style={styles.welcomeSub}>
                Sign in to keep shortlisting programs and drafting your statement of purpose.
              </Text>

              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                style={[
                  styles.input,
                  emailFocused && styles.inputFocused,
                ]}
                value={email}
                onChangeText={setEmail}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => setEmailFocused(false)}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                placeholder="Email"
                placeholderTextColor="#9CA3AF"
                editable={!emailLoading && !loading}
                accessibilityLabel="Email"
              />

              <Text style={[styles.fieldLabel, styles.passwordLabel]}>
                Password
              </Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={[
                    styles.input,
                    styles.passwordInput,
                    passwordFocused && styles.inputFocused,
                  ]}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="password"
                  placeholder="Password"
                  placeholderTextColor="#9CA3AF"
                  editable={!emailLoading && !loading}
                  accessibilityLabel="Password"
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  style={styles.showToggle}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                >
                  <Text style={styles.showToggleText}>
                    {showPassword ? "Hide" : "Show"}
                  </Text>
                </Pressable>
              </View>

              {loginError ? (
                <Text style={styles.inlineError}>{loginError}</Text>
              ) : null}

              <Pressable
                onPress={onEmailLogin}
                disabled={
                  emailLoading ||
                  loading ||
                  !EMAIL_RE.test(email.trim()) ||
                  !password
                }
                style={[
                  styles.primaryBtn,
                  (emailLoading ||
                    loading ||
                    !EMAIL_RE.test(email.trim()) ||
                    !password) &&
                    styles.btnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Sign in"
              >
                {emailLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Sign in</Text>
                )}
              </Pressable>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              {providers.includes("github") && (
                <Pressable
                  onPress={() => {
                    setLoginError(null);
                    startLogin("github");
                  }}
                  style={styles.oauthBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Continue with GitHub"
                >
                  <FontAwesome
                    name="github"
                    size={20}
                    color={PALETTE.blueDark}
                    style={styles.oauthIcon}
                  />
                  <Text style={styles.oauthBtnText}>Continue with GitHub</Text>
                </Pressable>
              )}

              {API.DEV_LOGIN_ENABLED && (
                <Pressable
                  onPress={startDevLogin}
                  style={[styles.oauthBtn, styles.devBtn, styles.oauthBtnSpaced]}
                  accessibilityRole="button"
                  accessibilityLabel="Dev login (local only)"
                >
                  <Text style={[styles.oauthBtnText, { fontWeight: "800" }]}>
                    Dev login (local only)
                  </Text>
                </Pressable>
              )}

              {loading && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator />
                  <Text style={styles.loadingText}>Signing in…</Text>
                </View>
              )}

              <View style={styles.footerRow}>
                <Text style={styles.footerMuted}>New to GradQuest? </Text>
                <Pressable
                  onPress={() => {
                    setLoginError(null);
                    navigation.navigate("SignUp");
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Create an account"
                >
                  <Text style={styles.footerLink}>Create an account</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        )}

        {/* If inside WebView, show WebView */}
        {showWeb && !!loginUrl && (
          <View style={styles.webWrap}>
            <WebView
              key={webKey}
              source={{ uri: loginUrl }}
              originWhitelist={["*"]}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              incognito={false}
              cacheEnabled
              onNavigationStateChange={onWebNav}
              onMessage={(event) => {
                try {
                  const msg = JSON.parse(event?.nativeEvent?.data || "{}");
                  if (msg?.type === "ME") {
                    const payload = msg.payload || null;
                    setMe(payload);

                    // If we got a real authenticated response, close the WebView and continue
                    if (looksAuthenticated(payload)) {
                      setLoading(false);
                      setShowWeb(false);
                    } else {
                      setLoading(false);
                    }
                  }
                } catch (e) {
                  // ignore
                }
              }}
              injectedJavaScript={`
                (function () {
                  try {
                    var href = String(window.location.href || "");
                    var target = "${API.OAUTH_FINAL}";
                    if (target && href.indexOf(target) === 0) {
                      fetch("/api/me", { credentials: "include" })
                        .then(function (r) { return r.json(); })
                        .then(function (data) {
                          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: "ME", payload: data }));
                          }
                        })
                        .catch(function () {});
                    }
                  } catch (e) {}
                })();
                true;
              `}
              startInLoadingState
            />

            {loading && (
              <View style={styles.webOverlay}>
                <ActivityIndicator />
                <Text style={styles.loadingText}>Finishing sign-in…</Text>
              </View>
            )}
          </View>
        )}

        {/* If authenticated, show confirmation + continue */}
        {isAuthed && !showWeb && (
          <View style={styles.card}>
            <Text style={styles.title}>Signed in</Text>
            <Text style={styles.sub}>
              You’re signed in with {providerLabel}.
            </Text>

            <View style={{ height: 14 }} />

            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} />
            ) : null}

            <View style={{ height: 10 }} />

            <Text style={styles.meText}>{me?.name || me?.login || ""}</Text>

            <View style={{ height: 18 }} />

            <Pressable onPress={onContinue} style={styles.continueBtn}>
              <Text style={styles.continueText}>Continue</Text>
            </Pressable>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#fff",
  },
  header: {
    height: 54,
    paddingHorizontal: 14,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#fff",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0B1220",
  },
  logo: {
    width: 36,
    height: 36,
    resizeMode: "contain",
  },
  headerAccent: {
    height: 3,
    backgroundColor: PALETTE.blue,
  },
  content: {
    flex: 1,
    padding: 16,
    justifyContent: "center",
  },
  contentSignedOut: {
    padding: 0,
    justifyContent: "flex-start",
  },
  signedOutContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  signInCard: {
    width: "100%",
    maxWidth: 400,
    marginTop: 32,
    borderRadius: 16,
    backgroundColor: PALETTE.white,
    padding: 28,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cardBrandLogo: {
    width: 148,
    height: 148,
    resizeMode: "contain",
    alignSelf: "center",
    marginBottom: 12,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#0B1220",
    textAlign: "center",
  },
  welcomeSub: {
    marginTop: 8,
    marginBottom: 24,
    fontSize: 14,
    color: PALETTE.grayText,
    lineHeight: 20,
    textAlign: "center",
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: PALETTE.blueDark,
    marginBottom: 6,
  },
  passwordLabel: {
    marginTop: 14,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: "#0B1220",
    backgroundColor: PALETTE.white,
  },
  inputFocused: {
    borderColor: PALETTE.blue,
  },
  passwordRow: {
    position: "relative",
    justifyContent: "center",
  },
  passwordInput: {
    paddingRight: 64,
  },
  showToggle: {
    position: "absolute",
    right: 12,
    height: 46,
    justifyContent: "center",
  },
  showToggleText: {
    fontSize: 13,
    fontWeight: "600",
    color: PALETTE.blue,
  },
  inlineError: {
    marginTop: 10,
    fontSize: 13,
    color: "#B91C1C",
    lineHeight: 18,
  },
  primaryBtn: {
    marginTop: 16,
    height: 48,
    borderRadius: 12,
    backgroundColor: PALETTE.blue,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  primaryBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
  btnDisabled: {
    opacity: 0.7,
  },
  dividerRow: {
    marginVertical: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#E5E7EB",
  },
  dividerText: {
    fontSize: 13,
    color: PALETTE.grayText,
  },
  oauthBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: PALETTE.blueSoft,
    borderWidth: 1,
    borderColor: PALETTE.blue,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    width: "100%",
  },
  oauthBtnSpaced: {
    marginTop: 12,
  },
  oauthIcon: {
    marginRight: 8,
  },
  oauthBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.blueDark,
  },
  devBtn: {
    backgroundColor: PALETTE.blueSoft,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: PALETTE.blue,
  },
  loadingRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: PALETTE.grayText,
    marginLeft: 10,
  },
  footerRow: {
    marginTop: 24,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
  },
  footerMuted: {
    fontSize: 14,
    color: PALETTE.grayText,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: "600",
    color: PALETTE.blue,
  },
  // Signed-in confirmation card (unchanged layout)
  card: {
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0B1220",
  },
  sub: {
    marginTop: 6,
    fontSize: 14,
    color: PALETTE.grayText,
    lineHeight: 20,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignSelf: "center",
  },
  meText: {
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: "#0B1220",
  },
  continueBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: PALETTE.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  continueText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
  webWrap: {
    height: 520,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  webOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255,255,255,0.92)",
    flexDirection: "row",
    alignItems: "center",
  },
});

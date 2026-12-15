import * as React from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ActivityIndicator,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import API from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { resolveHomeRoute } from "../lib/homeRoute";

const PALETTE = {
  white: "#FFFFFF",
  blueDark: "#053F7C",
  blue: "#0061A8",
  grayText: "#6B7280",
  border: "#E5E7EB",
  error: "#B00020",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN = 8;

function readError(data, fallback) {
  if (!data || typeof data !== "object") return fallback;
  return data.error || data.message || data.detail || fallback;
}

export default function SignUpScreen() {
  const navigation = useNavigation();
  const { setMe } = useAuth();

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState({});
  const [formError, setFormError] = React.useState(null);
  const [loading, setLoading] = React.useState(false);

  const validate = () => {
    const next = {};
    if (!name.trim()) next.name = "Name is required";
    if (!email.trim() || !EMAIL_RE.test(email.trim())) {
      next.email = "Enter a valid email address";
    }
    if (!password || password.length < PASSWORD_MIN) {
      next.password = `Password must be at least ${PASSWORD_MIN} characters`;
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = React.useCallback(async () => {
    setFormError(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await fetch(API.AUTH_SIGNUP, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(readError(data, "Could not create account. Try again."));
        return;
      }
      setMe(data);
      const route = await resolveHomeRoute();
      navigation.reset({ index: 0, routes: [route] });
    } catch (e) {
      setFormError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }, [name, email, password, navigation, setMe]);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
        >
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Sign up</Text>
        <Image
          source={require("../../assets/gradquest_logo.png")}
          style={styles.logo}
        />
      </View>
      <View style={styles.headerAccent} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.title}>Create your account</Text>
            <Text style={styles.sub}>
              Use your name, email, and a password. No GitHub required.
            </Text>

            <Text style={styles.label}>Name</Text>
            <TextInput
              style={[styles.input, fieldErrors.name && styles.inputError]}
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="name"
              placeholder="Your name"
              placeholderTextColor="#9CA3AF"
              editable={!loading}
            />
            {fieldErrors.name ? (
              <Text style={styles.fieldError}>{fieldErrors.name}</Text>
            ) : null}

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={[styles.input, fieldErrors.email && styles.inputError]}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              placeholder="you@example.com"
              placeholderTextColor="#9CA3AF"
              editable={!loading}
            />
            {fieldErrors.email ? (
              <Text style={styles.fieldError}>{fieldErrors.email}</Text>
            ) : null}

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={[styles.input, fieldErrors.password && styles.inputError]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              placeholder={`At least ${PASSWORD_MIN} characters`}
              placeholderTextColor="#9CA3AF"
              editable={!loading}
            />
            {fieldErrors.password ? (
              <Text style={styles.fieldError}>{fieldErrors.password}</Text>
            ) : null}

            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

            <Pressable
              onPress={onSubmit}
              disabled={loading}
              style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Create account</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  header: {
    height: 54,
    paddingHorizontal: 14,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#fff",
  },
  backText: { fontSize: 16, fontWeight: "600", color: PALETTE.blue, width: 48 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#0B1220" },
  logo: { width: 36, height: 36, resizeMode: "contain" },
  headerAccent: { height: 3, backgroundColor: PALETTE.blue },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 18,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  title: { fontSize: 22, fontWeight: "800", color: "#0B1220" },
  sub: {
    marginTop: 6,
    marginBottom: 14,
    fontSize: 14,
    color: PALETTE.grayText,
    lineHeight: 20,
  },
  label: {
    marginTop: 10,
    marginBottom: 6,
    fontSize: 13,
    fontWeight: "700",
    color: PALETTE.blueDark,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: "#0B1220",
    backgroundColor: "#fff",
  },
  inputError: { borderColor: PALETTE.error },
  fieldError: { marginTop: 4, fontSize: 13, color: PALETTE.error },
  errorText: {
    marginTop: 14,
    fontSize: 14,
    color: PALETTE.error,
    lineHeight: 20,
  },
  primaryBtn: {
    marginTop: 18,
    height: 48,
    borderRadius: 12,
    backgroundColor: PALETTE.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "800" },
});

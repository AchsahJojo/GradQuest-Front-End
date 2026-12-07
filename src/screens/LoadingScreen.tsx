import React, { useEffect, useState } from "react";
import { Image, Platform, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { resolveHomeRoute } from "../lib/homeRoute";

const SPLASH_MS = 1500;

// 🎨 Simple color palette
const PALETTE = {
  bg: "#FFFFFF",
};

function wantsTutorialPreview(): boolean {
  return (
    typeof __DEV__ !== "undefined" &&
    __DEV__ &&
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("tutorialPreview") === "1"
  );
}

export default function LoadingScreen() {
  const navigation = useNavigation<any>();
  const { me } = useAuth();
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    // Skip splash delay for layout preview so screenshots are fast.
    const delay = wantsTutorialPreview() ? 0 : SPLASH_MS;
    const timer = setTimeout(() => setSplashDone(true), delay);
    return () => clearTimeout(timer);
  }, []);

  // Leave the splash once it has shown and the session check (/api/me) has answered.
  useEffect(() => {
    if (!splashDone) return;
    // Dev web layout preview: jump straight to Tabs so Dashboard coach marks can show
    // without needing a CORS-friendly new-user session on this port.
    if (wantsTutorialPreview()) {
      navigation.reset({ index: 0, routes: [{ name: "Tabs" }] });
      return;
    }
    if (me === null) return;
    let cancelled = false;
    (async () => {
      const route = me.authenticated ? await resolveHomeRoute() : { name: "Home" };
      if (!cancelled) navigation.reset({ index: 0, routes: [route] });
    })();
    return () => {
      cancelled = true;
    };
  }, [splashDone, me, navigation]);

  return (
    <SafeAreaView style={styles.container}>
      {/* Your logo or splash image */}
      <Image
        source={require("../../assets/gradquest_logo.png")}
        style={styles.logo}
        resizeMode="contain"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: PALETTE.bg,
    justifyContent: "center",
    alignItems: "center",
  },
  logo: {
    width: 200, // adjust for your design
    height: 200,
  },
});

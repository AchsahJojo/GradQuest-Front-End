import * as React from "react";
import {
  SafeAreaView,
  View,
  Text,
  Pressable,
  StyleSheet,
  StatusBar,
  Image,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";

const PALETTE = {
  blueDark: "#053F7C",
  blue: "#0061A8",
  gold: "#FFC727",
  white: "#FFFFFF",
  textDark: "#001B33",
  subtext: "#4B5563",
  softBlue: "#E5F3FF",
  border: "#DCE8F2",
};

const BREAKPOINT = 760;

export default function HomeScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { width } = useWindowDimensions();
  const isPhone = width < BREAKPOINT;
  const sessionExpired = (route?.params as any)?.sessionExpired === true;

  const goToOAuth = () => navigation.navigate("OAuth" as never);
  const goToSignUp = () => navigation.navigate("SignUp" as never);

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <View style={{ width: 40 }} />
        <Text style={styles.headerTitle}>GradQuest</Text>
        <Image
          source={require("../../assets/gradquest_logo.png")}
          style={styles.logo}
        />
      </View>

      <View style={styles.headerAccent} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: isPhone ? 20 : 24,
            paddingBottom: 56,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          {sessionExpired ? (
            <Text style={styles.noticeText} accessibilityRole="alert">
              Your session has ended. Please sign in again.
            </Text>
          ) : null}

          <View
            style={[
              styles.hero,
              { paddingTop: isPhone ? 40 : 64 },
            ]}
          >
            <View style={styles.pill}>
              <View style={styles.pillDot} />
              <Text style={styles.pillText}>For master's applicants</Text>
            </View>

            <Text
              style={[
                styles.headline,
                { fontSize: isPhone ? 30 : 44, lineHeight: isPhone ? 36 : 50 },
              ]}
            >
              Find grad programs that fit you, and start your statement of
              purpose
            </Text>

            <Text
              style={[
                styles.paragraph,
                {
                  fontSize: isPhone ? 16 : 18,
                  lineHeight: isPhone ? 24 : 28,
                  marginTop: isPhone ? 16 : 18,
                },
              ]}
            >
              GradQuest compares your résumé with checked facts about each
              program, helps you begin your statement of purpose, and keeps your
              deadlines and tasks in one place.
            </Text>

            <View
              style={[
                styles.ctaRow,
                isPhone && styles.ctaRowPhone,
              ]}
            >
              <Pressable
                onPress={goToOAuth}
                accessibilityRole="button"
                accessibilityLabel="Sign in"
                style={({ pressed }) => [
                  styles.primaryButton,
                  isPhone && styles.buttonFullWidth,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.primaryButtonText}>Sign in</Text>
              </Pressable>

              <Pressable
                onPress={goToSignUp}
                accessibilityRole="button"
                accessibilityLabel="Create an account"
                style={({ pressed }) => [
                  styles.secondaryButton,
                  isPhone && styles.buttonFullWidth,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.secondaryButtonText}>Create an account</Text>
              </Pressable>
            </View>
          </View>

          <View
            style={[
              styles.features,
              {
                marginTop: isPhone ? 40 : 64,
                flexDirection: isPhone ? "column" : "row",
                gap: isPhone ? 14 : 18,
              },
            ]}
          >
            <FeatureCard
              isPhone={isPhone}
              icon={
                <Feather name="search" size={24} color={PALETTE.blue} />
              }
              title="Shortlist programs that fit you"
              description="See which programs match your background, and save the ones you want to apply to."
            />
            <FeatureCard
              isPhone={isPhone}
              icon={
                <Feather name="edit-3" size={24} color={PALETTE.blue} />
              }
              title="Start your statement of purpose"
              description="Get an opening draft built from checked program facts that connect to your résumé, then make it your own."
            />
            <FeatureCard
              isPhone={isPhone}
              icon={
                <MaterialCommunityIcons
                  name="calendar-check"
                  size={24}
                  color={PALETTE.blue}
                />
              }
              title="Keep deadlines and tasks together"
              description="Track your saved applications, deadlines, and reminders so nothing slips."
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FeatureCard({
  icon,
  title,
  description,
  isPhone,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  isPhone: boolean;
}) {
  return (
    <View style={[styles.featureCard, isPhone && styles.featureCardPhone]}>
      <View style={[styles.iconBox, isPhone && styles.iconBoxPhone]}>
        {icon}
      </View>
      <View style={isPhone ? styles.featureTextCol : undefined}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDescription}>{description}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.white,
  },

  header: {
    paddingTop: 40,
    paddingBottom: 10,
    paddingHorizontal: 20,
    backgroundColor: PALETTE.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerAccent: {
    height: 4,
    backgroundColor: PALETTE.gold,
    width: "100%",
  },
  logo: {
    width: 52,
    height: 52,
    resizeMode: "contain",
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: PALETTE.blueDark,
  },

  scrollContent: {
    alignItems: "center",
  },
  content: {
    width: "100%",
    maxWidth: 1080,
  },

  noticeText: {
    backgroundColor: "#FFF5F6",
    color: "#B00020",
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 16,
  },

  hero: {
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PALETTE.softBlue,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    marginBottom: 20,
  },
  pillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PALETTE.gold,
    marginRight: 8,
  },
  pillText: {
    fontSize: 13,
    fontWeight: "700",
    color: PALETTE.blueDark,
  },
  headline: {
    fontWeight: "800",
    color: PALETTE.blueDark,
    textAlign: "center",
    maxWidth: 760,
  },
  paragraph: {
    color: PALETTE.subtext,
    textAlign: "center",
    maxWidth: 620,
  },

  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    marginTop: 32,
  },
  ctaRowPhone: {
    flexDirection: "column",
    width: "100%",
    gap: 12,
  },
  primaryButton: {
    height: 48,
    minWidth: 200,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PALETTE.blue,
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.white,
  },
  secondaryButton: {
    height: 48,
    minWidth: 200,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PALETTE.softBlue,
    borderWidth: 1,
    borderColor: PALETTE.blue,
    paddingHorizontal: 20,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.blueDark,
  },
  buttonFullWidth: {
    width: "100%",
    minWidth: 0,
  },
  pressed: {
    opacity: 0.85,
  },

  features: {
    width: "100%",
  },
  featureCard: {
    flex: 1,
    backgroundColor: PALETTE.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
    paddingVertical: 22,
    paddingHorizontal: 20,
  },
  featureCardPhone: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: PALETTE.softBlue,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  iconBoxPhone: {
    marginBottom: 0,
  },
  featureTextCol: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: PALETTE.textDark,
  },
  featureDescription: {
    fontSize: 15,
    lineHeight: 22,
    color: PALETTE.subtext,
    marginTop: 8,
  },
});

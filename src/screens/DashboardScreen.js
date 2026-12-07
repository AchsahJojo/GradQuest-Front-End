import React, {
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Pressable,
  Linking,
  Image,
  Platform,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useSavedApps } from "../context/SavedAppsContext";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../lib/api";
import { markTutorialSeen, shouldShowTutorial } from "../lib/tutorial";
import UnsaveConfirmModal from "../components/UnsaveConfirmModal";

const PALETTE = {
  blueDark: "#053F7C",
  blue: "#0061A8",
  gold: "#FFC727",
  white: "#FFFFFF",
  textDark: "#001B33",
  subtext: "#4B5563",

  // extra keys used by tutorial styles
  bg: "#FFFFFF",
  primary: "#00A7E1",
  navy: "#003459",
  cardBorder: "#DCE8F2",
  danger: "#B00020",
};

const SAVE_NOTE_DISMISS_MS = 10000;

/** Matches RootNavigator tabBarStyle.height so the spotlight aligns with tabs. */
const TAB_BAR_HEIGHT = 64;
const DIM = "rgba(0,0,0,0.55)";

/**
 * Coach-mark overlay: card + controls stack above a cutout over the tab bar
 * so the explained tab stays visible and Continue never overlaps the card.
 */
function TutorialOverlay({
  visible,
  step,
  bubbles,
  onNext,
  onBack,
  onSkip,
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bottomInset = Math.max(insets.bottom, Platform.OS === "web" ? 0 : 0);
  const tabStripHeight = TAB_BAR_HEIGHT + bottomInset;
  const current = bubbles[step] || bubbles[0];
  const isLast = step >= bubbles.length - 1;
  const cardMaxWidth = width < 480 ? Math.min(width - 24, 420) : 420;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={tut.root} accessibilityViewIsModal>
        {/* Dimmed main area — card + controls in normal flow (no absolute overlap) */}
        <View style={tut.dimBody}>
          <View style={tut.spacer} />

          <View style={tut.contentPad}>
            <View style={[tut.cardWrap, { maxWidth: cardMaxWidth }]}>
              <Text style={tut.stepCount}>
                {step + 1} of {bubbles.length}
              </Text>
              <Text style={tut.title}>{current.title}</Text>
              <Text style={tut.body}>{current.body}</Text>
            </View>

            <View style={tut.controls}>
              <View style={tut.secondaryRow}>
                <Pressable
                  onPress={onBack}
                  disabled={step === 0}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: step === 0 }}
                  style={tut.secondaryBtn}
                >
                  <Text
                    style={[
                      tut.secondaryText,
                      step === 0 && tut.secondaryTextDisabled,
                    ]}
                  >
                    Back
                  </Text>
                </Pressable>
                <Pressable
                  onPress={onSkip}
                  accessibilityRole="button"
                  style={tut.secondaryBtn}
                >
                  <Text style={tut.secondaryText}>Skip</Text>
                </Pressable>
              </View>
              <Pressable
                style={tut.nextBtn}
                onPress={onNext}
                accessibilityRole="button"
              >
                <Text style={tut.nextText}>
                  {isLast ? "Go to Settings" : "Continue"}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Full-bleed arrow so leftPct matches the equal-width tab slots */}
          <View style={tut.arrowRow} pointerEvents="none">
            <View
              style={[
                tut.arrow,
                { left: `${current.leftPct}%`, marginLeft: -10 },
              ]}
            />
          </View>
        </View>

        {/* Transparent cutouts over the real tab bar; active tab is spotlighted */}
        <View style={[tut.tabStrip, { height: tabStripHeight }]}>
          {bubbles.map((b, i) => {
            const active = i === step;
            return (
              <View
                key={b.title}
                style={[tut.tabSlot, active ? tut.tabSlotActive : tut.tabSlotDim]}
                accessibilityLabel={
                  active ? `${b.title} (highlighted)` : undefined
                }
              />
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

export default function DashboardScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  // models / preferences UI
  const [modelsModalVisible, setModelsModalVisible] = useState(false);
  const [selectedCollege, setSelectedCollege] = useState(null);

  // saved apps context
  const { savedApps, saveSchool, removeSchool, reloadSaved } = useSavedApps();
  const [saveError, setSaveError] = useState(null);
  const [saveNote, setSaveNote] = useState(null);
  const [unsaveTarget, setUnsaveTarget] = useState(null); // { id, name }
  const [unsaveBusy, setUnsaveBusy] = useState(false);

  // Auto-dismiss save confirmation so it can be read but does not linger.
  useEffect(() => {
    if (!saveNote) return undefined;
    const timer = setTimeout(() => setSaveNote(null), SAVE_NOTE_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [saveNote]);

  // Reminders deleted on the Reminders tab unsave their school too.
  useFocusEffect(
    useCallback(() => {
      reloadSaved();
    }, [reloadSaved])
  );

  // Auth + preference-based recommendations
  const { me, setMe } = useAuth();

  // Any top schools passed in via navigation (e.g., after saving preferences)
  const routeTopSchools = route?.params?.topSchools ?? null;

  const parseTopPayload = (payload) => {
    if (!payload) return { matches: [], message: null, nextOpenTerm: null };
    if (Array.isArray(payload)) {
      return { matches: payload, message: null, nextOpenTerm: null };
    }
    if (Array.isArray(payload.matches)) {
      return {
        matches: payload.matches,
        message: payload.message ?? null,
        nextOpenTerm: payload.nextOpenTerm ?? null,
      };
    }
    return { matches: [], message: null, nextOpenTerm: null };
  };

  const initialTop = parseTopPayload(routeTopSchools);
  const [topSchools, setTopSchools] = useState(initialTop.matches);
  const [matchMessage, setMatchMessage] = useState(initialTop.message);
  const [nextOpenTerm, setNextOpenTerm] = useState(initialTop.nextOpenTerm);
  const [loadingTop, setLoadingTop] = useState(false);

  // Keep local state in sync when we navigate here with fresh results
  useEffect(() => {
    const parsed = parseTopPayload(routeTopSchools);
    if (parsed.matches.length > 0 || parsed.message) {
      setTopSchools(parsed.matches);
      setMatchMessage(parsed.message);
      setNextOpenTerm(parsed.nextOpenTerm);
    }
  }, [routeTopSchools]);

  // On first load after authentication, fetch ranked matches (top N from backend).
  // using the preferences already saved from Profile Intake.
  useEffect(() => {
    let cancelled = false;

    const fetchTopSchools = async () => {
      const routed = parseTopPayload(routeTopSchools);
      if (routed.matches.length > 0) {
        return;
      }

      try {
        if (!me?.authenticated) {
          return;
        }
        setLoadingTop(true);

        const res = await apiFetch("/api/schools/top5");

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          console.warn(
            "Dashboard: failed to fetch top schools",
            res.status,
            text
          );
          return;
        }

        const json = await res.json();
        const parsed = parseTopPayload(json);
        if (!cancelled) {
          setTopSchools(parsed.matches);
          setMatchMessage(parsed.message);
          setNextOpenTerm(parsed.nextOpenTerm);
        }
      } catch (err) {
        if (!cancelled) {
          console.warn("Dashboard: error fetching top schools", err);
        }
      } finally {
        if (!cancelled) {
          setLoadingTop(false);
        }
      }
    };

    fetchTopSchools();

    return () => {
      cancelled = true;
    };
  }, [me, routeTopSchools]);

  // Prefer top schools from profile preferences; fall back to saved apps
  const dataToShow =
    Array.isArray(topSchools) && topSchools.length > 0
      ? topSchools
      : savedApps || [];

  const openUrl = (url) =>
    url && Linking.openURL(url).catch(() => {});

  // ===== Tutorial gating (server-truth via /api/me) =====
  // Show only for brand-new users (tutorialSeen === false or justCreated).
  // Absent fields → hide (tolerant of Back-End without the contract yet).
  const [showTutorial, setShowTutorial] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    // Dev-only web preview: ?tutorialPreview=1 forces the coach marks
    // (useful when verifying layout without a new-user session / CORS).
    const preview =
      typeof __DEV__ !== "undefined" &&
      __DEV__ &&
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("tutorialPreview") === "1";
    setShowTutorial(preview || shouldShowTutorial(me));
  }, [me]);

  // Positions correspond to approximate centers for 4 tabs
  const bubbles = useMemo(
    () => [
      // leftPct = center of each equal-width tab (4 tabs → 12.5 / 37.5 / 62.5 / 87.5)
      {
        title: "Dashboard",
        body: "Your home base for shortcuts and saved schools.",
        leftPct: 12.5,
      },
      {
        title: "Saved",
        body: "Quick access to the schools you’re tracking.",
        leftPct: 37.5,
      },
      {
        title: "Reminders",
        body: "Deadlines & financial aid reminders live here.",
        leftPct: 62.5,
      },
      {
        title: "Settings",
        body: "Tune your preferences to personalize results.",
        leftPct: 87.5,
      },
    ],
    []
  );

  const onNext = () => {
    if (step < bubbles.length - 1) {
      setStep((s) => s + 1);
    } else {
      setShowTutorial(false);
      navigation.navigate("Settings", { tutorialMode: true });
    }
  };

  const onBack = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  const onSkip = async () => {
    setShowTutorial(false);
    const result = await markTutorialSeen();
    if (result.me && typeof result.me === "object") {
      setMe({ ...(me || {}), ...result.me, tutorialSeen: true });
    } else {
      setMe({ ...(me || {}), tutorialSeen: true });
    }
  };

  const keyForItem = useCallback(
    (item, idx) =>
      String(item?.id ?? item?.schoolId ?? item?.name ?? idx),
    []
  );

  const renderEmpty = () => (
    <View style={s.empty}>
      <Text style={s.emptyTitle}>Your dashboard</Text>
      <Text style={s.emptySub}>
        Save colleges to see them here, set reminders, and keep everything
        organized.
      </Text>
    </View>
  );

  const toggleSaved = async (item, id, saved) => {
    setSaveError(null);
    setSaveNote(null);
    if (saved) {
      const name = item.name ?? item.schoolName ?? "Untitled";
      setUnsaveTarget({ id, name });
      return;
    }
    const result = await saveSchool({
      id,
      name: item.name ?? item.schoolName ?? "Untitled",
      company: item.programName ?? item.program ?? "Program info",
      link: item.websiteUrl ?? item.website ?? null,
    });
    if (!result?.ok) {
      setSaveError("We couldn't save that school. Please try again.");
      return;
    }
    if (result.needsEmail) {
      setSaveNote(
        "Saved. Add a real email in Settings to get deadline reminder emails."
      );
      return;
    }
    if (result.deadlineIsPlaceholder) {
      setSaveNote(
        "Saved. No published deadline was found — we’ll still send a general awareness reminder."
      );
      return;
    }
    setSaveNote(
      "Saved. We’ll email a deadline reminder about 2 weeks before."
    );
  };

  const confirmUnsave = async () => {
    if (!unsaveTarget) return;
    setUnsaveBusy(true);
    setSaveError(null);
    try {
      if (!(await removeSchool(unsaveTarget.id))) {
        setSaveError("We couldn't remove that school. Please try again.");
      }
      setUnsaveTarget(null);
    } finally {
      setUnsaveBusy(false);
    }
  };

  const formatTermLine = (item) => {
    if (!item?.term || !item?.startYear) return null;
    const termLabel =
      String(item.term).charAt(0) +
      String(item.term).slice(1).toLowerCase();
    let line = `${termLabel} ${item.startYear}`;
    if (item.deadline) {
      const d = new Date(item.deadline + "T00:00:00");
      const pretty = d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      line += ` · Apply by ${pretty}`;
    }
    return line;
  };

  const renderItem = ({ item }) => {
    const id = item.id ?? item.schoolId ?? item.name;
    const saved = savedApps.find((a) => a.id === id);

    const name =
      item.name ?? item.schoolName ?? item.programName ?? "Untitled";
    const program =
      item.programName ??
      item.program ??
      item.programType ??
      "Program info";
    const website =
      item.programPageUrl ??
      item.websiteUrl ??
      item.website ??
      item.link ??
      null;
    const termLine = formatTermLine(item);
    const reasons = Array.isArray(item.matchReasons)
      ? item.matchReasons.filter(Boolean).join("; ")
      : null;
    const verified = item.lastVerified
      ? `Data verified ${item.lastVerified}`
      : null;

    return (
      <View style={s.card}>
        <View style={s.rankRow}>
          {item.rank != null ? (
            <Text style={s.rankBadge}>#{item.rank}</Text>
          ) : null}
          {item.matchScore != null ? (
            <Text style={s.scoreText}>
              Match {Number(item.matchScore).toFixed(0)}
            </Text>
          ) : null}
          {item.closingSoon ? (
            <Text style={s.closingSoon}>Closing soon</Text>
          ) : null}
        </View>
        <Text style={s.cardTitle}>{name}</Text>
        <Text style={s.cardSub}>{program}</Text>
        {termLine ? <Text style={s.termLine}>{termLine}</Text> : null}
        {reasons ? <Text style={s.reasons}>{reasons}</Text> : null}
        {verified ? (
          <Pressable onPress={() => website && openUrl(website)}>
            <Text style={s.verified}>{verified}</Text>
          </Pressable>
        ) : null}

        <View style={s.cardActions}>
          {website ? (
            <Pressable
              onPress={() => openUrl(website)}
              style={s.primaryBtn}
            >
              <Text style={s.primaryBtnText}>Visit</Text>
            </Pressable>
          ) : (
            <Text style={[s.cardSub, { opacity: 0.7 }]}>
              No website
            </Text>
          )}

          <TouchableOpacity
            onPress={() =>
              navigation.navigate("Statement", {
                schoolId: id,
                schoolName: name,
                programName: program,
              })
            }
            style={s.statementBtn}
            accessibilityLabel={`Draft statement for ${name}`}
          >
            <Text style={s.statementBtnText}>Statement</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => toggleSaved(item, id, saved)}
            style={saved ? s.removeBtn : s.saveBtn}
          >
            <Text style={saved ? s.removeBtnText : s.saveBtnText}>
              {saved ? "Remove" : "Save"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={s.screen}>
      {/* HEADER */}
      <View style={s.header}>
        <View style={{ width: 40 }} />
        <Text style={s.headerTitle}>Dashboard</Text>
        <Image
          source={require("../../assets/gradquest_logo.png")}
          style={s.logo}
        />
      </View>

      <View style={s.headerAccent} />

      {saveError ? (
        <Text style={s.errorText} accessibilityRole="alert">
          {saveError}
        </Text>
      ) : null}
      {saveNote ? (
        <View style={s.noteBanner}>
          <Text style={s.noteText}>{saveNote}</Text>
          {saveNote.includes("Settings") ? (
            <Pressable
              onPress={() => navigation.navigate("Settings", { promptEmail: true })}
              accessibilityLabel="Go to Settings to add email"
            >
              <Text style={s.noteLink}>Open Settings</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* MAIN LIST */}
      <FlatList
        contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
        data={dataToShow}
        keyExtractor={keyForItem}
        ListEmptyComponent={renderEmpty}
        ListHeaderComponent={
          matchMessage || nextOpenTerm ? (
            <View style={s.matchBanner}>
              {matchMessage ? (
                <Text style={s.matchBannerText}>{matchMessage}</Text>
              ) : null}
              {nextOpenTerm ? (
                <Text style={s.nextTermText}>
                  Next open term suggestion:{" "}
                  {String(nextOpenTerm.term || "")
                    .charAt(0)
                    .toUpperCase() +
                    String(nextOpenTerm.term || "")
                      .slice(1)
                      .toLowerCase()}{" "}
                  {nextOpenTerm.startYear}
                  {nextOpenTerm.schoolName
                    ? ` · ${nextOpenTerm.schoolName}`
                    : ""}
                </Text>
              ) : null}
            </View>
          ) : null
        }
        renderItem={renderItem}
      />

      {/* Models Modal (kept for future use) */}
      <Modal
        visible={modelsModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModelsModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <Text style={s.modalTitle}>Models</Text>

            <Text style={{ marginBottom: 8, color: "#374151" }}>
              {selectedCollege
                ? `${
                    selectedCollege.name ??
                    selectedCollege.schoolName ??
                    ""
                  } — ${
                    selectedCollege.programName ??
                    selectedCollege.program ??
                    ""
                  }`
                : ""}
            </Text>

            <FlatList
              data={[]}
              keyExtractor={(item) => String(item)}
              renderItem={({ item }) => (
                <Pressable
                  style={s.modelItem}
                  onPress={() => setModelsModalVisible(false)}
                >
                  <Text style={s.modelText}>{item}</Text>
                </Pressable>
              )}
            />

            <TouchableOpacity
              style={s.closeButton}
              onPress={() => setModelsModalVisible(false)}
            >
              <Text style={s.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <UnsaveConfirmModal
        visible={!!unsaveTarget}
        schoolName={unsaveTarget?.name}
        onCancel={() => !unsaveBusy && setUnsaveTarget(null)}
        onConfirm={confirmUnsave}
        busy={unsaveBusy}
      />

      {/* Tutorial overlay — web-safe stacked layout with tab spotlight */}
      <TutorialOverlay
        visible={showTutorial}
        step={step}
        bubbles={bubbles}
        onNext={onNext}
        onBack={onBack}
        onSkip={onSkip}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PALETTE.white },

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

  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: PALETTE.textDark,
  },
  emptySub: {
    marginTop: 8,
    fontSize: 16,
    color: PALETTE.subtext,
    textAlign: "center",
  },

  card: {
    backgroundColor: PALETTE.white,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#DCE8F2",
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: PALETTE.textDark,
  },
  cardSub: {
    color: PALETTE.subtext,
    marginTop: 3,
  },
  rankRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  rankBadge: {
    fontWeight: "800",
    color: PALETTE.blueDark,
    fontSize: 13,
  },
  scoreText: {
    fontSize: 12,
    color: PALETTE.subtext,
    fontWeight: "600",
  },
  closingSoon: {
    fontSize: 11,
    fontWeight: "700",
    color: "#B45309",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  termLine: {
    marginTop: 6,
    fontSize: 13,
    color: PALETTE.blueDark,
    fontWeight: "600",
  },
  reasons: {
    marginTop: 4,
    fontSize: 12,
    color: PALETTE.subtext,
  },
  verified: {
    marginTop: 4,
    fontSize: 11,
    color: PALETTE.blue,
    textDecorationLine: "underline",
  },
  matchBanner: {
    marginBottom: 12,
    padding: 12,
    backgroundColor: "#F0F7FC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DCE8F2",
  },
  matchBannerText: {
    fontSize: 13,
    color: PALETTE.textDark,
  },
  nextTermText: {
    marginTop: 6,
    fontSize: 12,
    color: PALETTE.subtext,
  },
  cardActions: {
    flexDirection: "row",
    marginTop: 12,
    alignItems: "center",
    columnGap: 10,
  },

  primaryBtn: {
    backgroundColor: PALETTE.blue,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: PALETTE.white,
    fontWeight: "700",
  },

  statementBtn: {
    backgroundColor: "#FFF8E1",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  statementBtnText: {
    color: PALETTE.blueDark,
    fontWeight: "700",
  },
  saveBtn: {
    backgroundColor: "#E6F8FF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  saveBtnText: {
    color: PALETTE.blueDark,
    fontWeight: "700",
  },
  removeBtn: {
    backgroundColor: "#FFF5F6",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  removeBtnText: {
    color: "#B00020",
    fontWeight: "700",
  },
  errorText: {
    color: PALETTE.danger,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  noteBanner: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  noteText: {
    color: PALETTE.blueDark,
    fontWeight: "600",
  },
  noteLink: {
    marginTop: 6,
    color: PALETTE.blue,
    fontWeight: "800",
  },

  // Models modal overlay (tutorial uses its own `tut` styles)
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },

  modalContent: {
    width: "90%",
    maxHeight: "70%",
    alignSelf: "center",
    marginBottom: 40,
    backgroundColor: PALETTE.white,
    borderRadius: 12,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 8,
  },
  modelItem: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#eee",
  },
  modelText: {
    fontSize: 16,
  },
  closeButton: {
    marginTop: 12,
    alignSelf: "flex-end",
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#007AFF",
    borderRadius: 8,
  },
  closeButtonText: {
    color: PALETTE.white,
    fontWeight: "600",
  },
});

// ===== Tutorial overlay styles (stacked; web + native) =====
const tut = StyleSheet.create({
  root: {
    flex: 1,
  },
  dimBody: {
    flex: 1,
    backgroundColor: DIM,
    justifyContent: "flex-end",
    // Keep Continue clear of the tab spotlight strip
    paddingBottom: 8,
  },
  contentPad: {
    paddingHorizontal: 16,
  },
  spacer: {
    flexGrow: 1,
    minHeight: 12,
  },
  cardWrap: {
    alignSelf: "center",
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    // Keep card above controls; never absolute-positioned over Continue
    marginBottom: 2,
    ...Platform.select({
      web: {
        boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
      },
      default: {
        elevation: 4,
        shadowColor: "#000",
        shadowOpacity: 0.15,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      },
    }),
  },
  stepCount: {
    fontSize: 12,
    fontWeight: "700",
    color: PALETTE.blue,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  title: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.textDark,
    marginBottom: 4,
  },
  body: {
    fontSize: 14,
    color: PALETTE.subtext,
    lineHeight: 20,
  },
  // Full-bleed so leftPct lines up with equal-width tab slots below
  arrowRow: {
    height: 14,
    width: "100%",
    alignSelf: "stretch",
    marginBottom: 10,
    position: "relative",
  },
  arrow: {
    position: "absolute",
    top: 0,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 12,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "#fff",
  },
  controls: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    gap: 12,
    marginBottom: 4,
  },
  secondaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  secondaryBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    minWidth: 64,
    ...Platform.select({
      web: { outlineStyle: "none" },
      default: {},
    }),
  },
  secondaryText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  secondaryTextDisabled: {
    opacity: 0.35,
  },
  nextBtn: {
    backgroundColor: PALETTE.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    ...Platform.select({
      web: { outlineStyle: "none" },
      default: {},
    }),
  },
  nextText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
  },
  tabStrip: {
    flexDirection: "row",
    width: "100%",
    backgroundColor: DIM,
  },
  tabSlot: {
    flex: 1,
  },
  tabSlotDim: {
    backgroundColor: DIM,
  },
  tabSlotActive: {
    backgroundColor: "transparent",
    borderWidth: 2.5,
    borderColor: PALETTE.gold,
    borderRadius: 12,
    marginHorizontal: 4,
    marginTop: 4,
    marginBottom: 4,
    // Soft glow so the spotlight reads clearly on web
    ...Platform.select({
      web: {
        boxShadow: `0 0 0 3px rgba(255,199,39,0.35)`,
      },
      default: {},
    }),
  },
});

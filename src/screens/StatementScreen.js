import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Linking,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { apiFetch } from "../lib/api";

const PALETTE = {
  blueDark: "#053F7C",
  blue: "#0061A8",
  gold: "#FFC727",
  white: "#FFFFFF",
  textDark: "#001B33",
  subtext: "#4B5563",
};

const DRAFT_LABEL = "Draft outline — edit before you use it";
const UNVERIFIED_FACULTY_SUBTITLE = "Research interests not verified.";
const WEAK_OVERLAP =
  "We found little connection between your résumé and this program's faculty or courses. The draft will leave those parts for you to write.";
const DEFAULT_VISIBLE_MATCHES = 8;

function matchSubtitle(pair) {
  if (typeof pair.subtitle === "string" && pair.subtitle.trim()) return pair.subtitle.trim();
  if (pair.factKind === "faculty") {
    if (pair.researchVerified === false) return UNVERIFIED_FACULTY_SUBTITLE;
    const detail = typeof pair.factDetail === "string" ? pair.factDetail.trim() : "";
    return detail || UNVERIFIED_FACULTY_SUBTITLE;
  }
  return "";
}

function matchQuotes(pair) {
  if (Array.isArray(pair.resumeQuotes) && pair.resumeQuotes.length > 0) {
    return pair.resumeQuotes.filter((quote) => typeof quote === "string" && quote.trim());
  }
  if (typeof pair.resumeText === "string" && pair.resumeText.trim()) {
    return pair.resumeText.split("\n").map((line) => line.trim()).filter(Boolean);
  }
  return [];
}

async function failureMessage(res, fallback) {
  try {
    const body = await res.json();
    if (typeof body.message === "string" && body.message.trim()) return body.message;
    if (typeof body.error === "string" && body.error.trim()) return body.error;
  } catch {
    // The response had no JSON body.
  }
  return fallback;
}

function formatUploadedAt(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function applyResumeMeta(body, fallbackName = "") {
  const name =
    typeof body?.filename === "string" && body.filename.trim()
      ? body.filename.trim()
      : fallbackName;
  const uploaded =
    typeof body?.uploadedAt === "string" && body.uploadedAt.trim()
      ? body.uploadedAt.trim()
      : "";
  return { name, uploaded };
}

export default function StatementScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const schoolId = route.params?.schoolId;
  const schoolName = route.params?.schoolName ?? "This school";
  const programName = route.params?.programName ?? "";

  const [status, setStatus] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [pastedPrompt, setPastedPrompt] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [fileName, setFileName] = useState("");
  const [uploadedAt, setUploadedAt] = useState("");
  const [draft, setDraft] = useState("");
  const [report, setReport] = useState(null);
  const [removedIds, setRemovedIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [matching, setMatching] = useState(false);
  const [actionError, setActionError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletedNote, setDeletedNote] = useState("");
  const [draftPersisted, setDraftPersisted] = useState(false);
  const [confirmDeleteDraft, setConfirmDeleteDraft] = useState(false);
  const [draftNote, setDraftNote] = useState("");
  const [showAllMatches, setShowAllMatches] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (schoolId == null) {
        setLoadError("Open this screen from a matched or saved school.");
        return;
      }
      setStatus(null);
      setLoadError("");
      try {
        const res = await apiFetch("/api/sop/programs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ schoolId }),
        });
        if (!res.ok) {
          if (!cancelled) setLoadError("We couldn't check this program's statement requirement.");
          return;
        }
        const body = await res.json();
        if (!cancelled) setStatus(body);
      } catch {
        if (!cancelled) setLoadError("We couldn't check this program's statement requirement.");
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [schoolId, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    async function loadDraft() {
      if (schoolId == null) return;
      setDraftPersisted(false);
      setDraftNote("");
      setConfirmDeleteDraft(false);
      try {
        const res = await apiFetch(`/api/statement-drafts?schoolId=${encodeURIComponent(schoolId)}`);
        if (cancelled) return;
        if (res.status === 404 || !res.ok) return;
        let body = {};
        try {
          body = await res.json();
        } catch {
          body = {};
        }
        if (typeof body.body === "string" && body.body.trim()) {
          setDraft(body.body);
          setDraftPersisted(true);
          setDraftNote("Saved draft");
        }
      } catch {
        // Missing or unreachable draft is fine; generate/save still works.
      }
    }
    loadDraft();
    return () => {
      cancelled = true;
    };
  }, [schoolId]);

  useEffect(() => {
    let cancelled = false;
    async function loadResume() {
      setFileName("");
      setUploadedAt("");
      try {
        const res = await apiFetch("/api/sop/resume");
        if (cancelled) return;
        if (res.status === 404 || !res.ok) return;
        let body = {};
        try {
          body = await res.json();
        } catch {
          body = {};
        }
        const meta = applyResumeMeta(body);
        if (meta.name) {
          setFileName(meta.name);
          setUploadedAt(meta.uploaded);
        }
      } catch {
        // Missing or unreachable résumé metadata is fine; upload still works.
      }
    }
    loadResume();
    return () => {
      cancelled = true;
    };
  }, []);

  const noStatement = status?.sopRequired === false;
  const unverified = status && status.sopRequired == null;
  const canRetry =
    schoolId != null &&
    (Boolean(loadError) || status?.pageStatus === "error" || status?.pageStatus === "unavailable");

  async function uploadFile() {
    setActionError("");
    let DocumentPicker;
    try {
      DocumentPicker = await import("expo-document-picker");
    } catch {
      setActionError("File upload is unavailable here. Paste the resume text instead.");
      return;
    }
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "text/plain"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const form = new FormData();
    form.append("schoolId", String(schoolId));
    if (asset.file) {
      form.append("file", asset.file, asset.name || "resume");
    } else {
      form.append("file", {
        uri: asset.uri,
        name: asset.name || "resume",
        type: asset.mimeType || "application/octet-stream",
      });
    }
    const res = await apiFetch("/api/sop/resume", { method: "POST", body: form });
    if (!res.ok) {
      setActionError("That resume could not be stored. Paste the text instead.");
      return;
    }
    let body = {};
    try {
      body = await res.json();
    } catch {
      body = {};
    }
    const meta = applyResumeMeta(body, asset.name || "Resume uploaded");
    setFileName(meta.name || asset.name || "Resume uploaded");
    setUploadedAt(meta.uploaded);
    setDeletedNote("");
  }

  async function onDeleteResume() {
    setActionError("");
    setDeletedNote("");
    setBusy(true);
    try {
      const res = await apiFetch("/api/sop/resume", { method: "DELETE" });
      let body = {};
      try {
        body = await res.json();
      } catch {
        body = {};
      }
      if (!res.ok || body.deleted !== true) {
        const failed = Array.isArray(body.failed) && body.failed.length > 0 ? ` (${body.failed.join(", ")})` : "";
        setActionError(`The résumé was not deleted${failed}.`);
        return;
      }
      setResumeText("");
      setFileName("");
      setUploadedAt("");
      setReport(null);
      setDraft("");
      setDraftPersisted(false);
      setDraftNote("");
      setConfirmDeleteDraft(false);
      setRemovedIds([]);
      setDeletedNote("Stored résumé deleted.");
    } catch {
      setActionError("The résumé was not deleted.");
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  async function onSaveDraft() {
    if (schoolId == null || !draft.trim()) return;
    setActionError("");
    setDraftNote("");
    setBusy(true);
    try {
      const res = await apiFetch("/api/statement-drafts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId, body: draft }),
      });
      if (!res.ok) {
        setActionError(await failureMessage(res, "The draft could not be saved."));
        return;
      }
      setDraftPersisted(true);
      setDraftNote("Draft saved.");
    } catch {
      setActionError("The draft could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteDraft() {
    if (schoolId == null) return;
    setActionError("");
    setDraftNote("");
    setBusy(true);
    try {
      const res = await apiFetch(`/api/statement-drafts?schoolId=${encodeURIComponent(schoolId)}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 404) {
        setActionError(await failureMessage(res, "The saved draft could not be deleted."));
        return;
      }
      setDraft("");
      setDraftPersisted(false);
      setDraftNote("Saved draft deleted.");
    } catch {
      setActionError("The saved draft could not be deleted.");
    } finally {
      setBusy(false);
      setConfirmDeleteDraft(false);
    }
  }

  async function storePastedResume() {
    if (!resumeText.trim()) return true;
    const resumeRes = await apiFetch("/api/sop/resume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schoolId, text: resumeText.trim() }),
    });
    if (!resumeRes.ok) {
      setActionError("The resume text could not be stored.");
      return false;
    }
    let body = {};
    try {
      body = await resumeRes.json();
    } catch {
      body = {};
    }
    const meta = applyResumeMeta(body, "resume.txt");
    setFileName(meta.name || "resume.txt");
    setUploadedAt(meta.uploaded);
    setDeletedNote("");
    return true;
  }

  function togglePair(pairId) {
    setRemovedIds((current) =>
      current.includes(pairId) ? current.filter((id) => id !== pairId) : [...current, pairId],
    );
  }

  async function onFindMatches() {
    setActionError("");
    setMatching(true);
    try {
      if (!(await storePastedResume())) return;
      const res = await apiFetch("/api/sop/overlap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId }),
      });
      if (!res.ok) {
        setReport(null);
        setActionError(await failureMessage(res, "Matches could not be loaded right now."));
        return;
      }
      const body = await res.json();
      setReport(body);
      setRemovedIds([]);
      setShowAllMatches(false);
    } catch {
      setActionError("Matches could not be loaded right now.");
    } finally {
      setMatching(false);
    }
  }

  async function onDraft() {
    setActionError("");
    setBusy(true);
    try {
      if (!(await storePastedResume())) return;
      const payload = {
        schoolId,
        mode: noStatement ? "motivation" : "opening",
        pastedPrompt: pastedPrompt.trim(),
      };
      if (report) {
        payload.pairIds = (report.pairs ?? [])
          .filter((pair) => !removedIds.includes(pair.pairId))
          .map((pair) => pair.pairId);
      }
      const res = await apiFetch("/api/sop/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setActionError(await failureMessage(res, "A draft could not be written right now."));
        return;
      }
      const body = await res.json();
      setDraft(body.paragraph || "");
    } catch {
      setActionError("A draft could not be written right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Pressable onPress={() => navigation.goBack()} accessibilityLabel="Back">
        <Text style={s.back}>Back</Text>
      </Pressable>
      <Text style={s.title}>{schoolName}</Text>
      {programName ? <Text style={s.sub}>{programName}</Text> : null}

      {!status && !loadError ? <ActivityIndicator color={PALETTE.blue} /> : null}
      {loadError ? <Text style={s.error}>{loadError}</Text> : null}

      {noStatement ? (
        <Text style={s.banner}>No statement required</Text>
      ) : null}
      {unverified ? (
        <Text style={s.note}>
          Whether this program asks for a statement is not verified from a public page.
        </Text>
      ) : null}
      {status?.message ? <Text style={s.note}>{status.message}</Text> : null}
      {typeof status?.verifiedAsOf === "string" && status.verifiedAsOf !== "" ? (
        <Text style={s.note}>{`Verified as of ${status.verifiedAsOf}`}</Text>
      ) : null}
      {canRetry ? (
        <Pressable
          style={s.secondary}
          onPress={() => setReloadKey((key) => key + 1)}
          accessibilityLabel="Try again"
        >
          <Text style={s.secondaryText}>Try again</Text>
        </Pressable>
      ) : null}
      {schoolId != null && (status || loadError) ? (
        confirmDelete ? (
          <View>
            <Text style={s.note}>Delete the stored résumé? This removes it from GradQuest.</Text>
            <Pressable
              style={s.secondary}
              onPress={onDeleteResume}
              disabled={busy || matching}
              accessibilityLabel="Confirm delete résumé"
            >
              <Text style={s.secondaryText}>Delete résumé</Text>
            </Pressable>
            <Pressable
              style={s.secondary}
              onPress={() => setConfirmDelete(false)}
              disabled={busy || matching}
              accessibilityLabel="Cancel résumé deletion"
            >
              <Text style={s.secondaryText}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            style={s.secondary}
            onPress={() => {
              setDeletedNote("");
              setConfirmDelete(true);
            }}
            disabled={busy || matching}
            accessibilityLabel="Delete my résumé"
          >
            <Text style={s.secondaryText}>Delete my résumé</Text>
          </Pressable>
        )
      ) : null}
      {deletedNote ? <Text style={s.note}>{deletedNote}</Text> : null}
      {actionError ? <Text style={s.error}>{actionError}</Text> : null}

      {status ? (
        <View>
          {noStatement ? (
            <Text style={s.note}>
              You can still draft an optional motivation outline. It is scaffolding to edit, not an essay to submit.
            </Text>
          ) : (
            <Text style={s.note}>
              Upload a resume and, if the application prompt is behind a login, paste that prompt. Draft outline builds scaffolding you can edit.
            </Text>
          )}

          {fileName ? (
            <View accessibilityLabel="Stored résumé">
              <Text style={s.label}>Stored résumé</Text>
              <Text style={s.note}>{fileName}</Text>
              {formatUploadedAt(uploadedAt) ? (
                <Text style={s.note}>{`Uploaded ${formatUploadedAt(uploadedAt)}`}</Text>
              ) : null}
            </View>
          ) : null}

          <Pressable
            style={s.secondary}
            onPress={uploadFile}
            accessibilityLabel={fileName ? "Replace resume" : "Upload resume"}
          >
            <Text style={s.secondaryText}>{fileName ? "Replace resume" : "Upload resume"}</Text>
          </Pressable>

          <Text style={s.label}>Or paste resume text</Text>
          <TextInput
            value={resumeText}
            onChangeText={setResumeText}
            multiline
            placeholder="Projects, courses, or jobs"
            style={s.input}
            accessibilityLabel="Resume text"
          />

          {noStatement ? null : (
            <>
              <Text style={s.label}>Pasted prompt (optional)</Text>
              <TextInput
                value={pastedPrompt}
                onChangeText={setPastedPrompt}
                multiline
                placeholder="Only if you copied it from the application"
                style={s.input}
                accessibilityLabel="Pasted prompt"
              />
            </>
          )}

          <Pressable
            style={s.secondary}
            onPress={onFindMatches}
            disabled={busy || matching}
            accessibilityLabel="Find matches"
          >
            <Text style={s.secondaryText}>Find matches</Text>
          </Pressable>
          {report?.weak ? <Text style={s.note}>{WEAK_OVERLAP}</Text> : null}
          {(() => {
            const pairs = report?.pairs ?? [];
            const visibleCount =
              typeof report?.visibleCount === "number" && report.visibleCount > 0
                ? report.visibleCount
                : DEFAULT_VISIBLE_MATCHES;
            const shown = showAllMatches ? pairs : pairs.slice(0, visibleCount);
            const hiddenCount = Math.max(0, pairs.length - visibleCount);
            return (
              <>
                {shown.map((pair) => {
                  const removed = removedIds.includes(pair.pairId);
                  const subtitle = matchSubtitle(pair);
                  const quotes = matchQuotes(pair);
                  return (
                    <View key={pair.pairId} style={s.matchCard}>
                      <Text style={s.matchName}>{pair.factName}</Text>
                      {subtitle ? <Text style={s.matchSubtitle}>{subtitle}</Text> : null}
                      {quotes.map((quote, index) => (
                        <Text key={`${pair.pairId}-q-${index}`} style={s.note}>
                          {quote}
                        </Text>
                      ))}
                      <Text
                        style={s.link}
                        accessibilityRole="link"
                        onPress={() => Linking.openURL(pair.sourceUrl)}
                      >
                        {pair.sourceUrl}
                      </Text>
                      <Pressable
                        style={s.secondary}
                        onPress={() => togglePair(pair.pairId)}
                        accessibilityLabel={`${removed ? "Restore" : "Remove"} ${pair.factName}`}
                      >
                        <Text style={s.secondaryText}>{removed ? "Restore" : "Remove"}</Text>
                      </Pressable>
                    </View>
                  );
                })}
                {hiddenCount > 0 && !showAllMatches ? (
                  <Pressable
                    style={s.secondary}
                    onPress={() => setShowAllMatches(true)}
                    accessibilityLabel="Show all"
                  >
                    <Text style={s.secondaryText}>Show all</Text>
                  </Pressable>
                ) : null}
              </>
            );
          })()}

          <Pressable
            style={s.primary}
            onPress={onDraft}
            disabled={busy || matching}
            accessibilityLabel={noStatement ? "Draft optional motivation" : "Draft outline"}
          >
            <Text style={s.primaryText}>
              {busy ? "Drafting..." : noStatement ? "Draft optional motivation" : "Draft outline"}
            </Text>
          </Pressable>
          {draftPersisted && draftNote === "Saved draft" ? (
            <Text style={s.note} accessibilityLabel="Saved draft">
              Saved draft
            </Text>
          ) : null}
          {draft ? (
            <View style={s.draftCard}>
              <Text style={s.draftLabel}>{DRAFT_LABEL}</Text>
              <TextInput
                style={s.draftBody}
                value={draft}
                onChangeText={setDraft}
                multiline
                accessibilityLabel={DRAFT_LABEL}
              />
            </View>
          ) : null}
          {draft.trim() ? (
            <Pressable
              style={s.secondary}
              onPress={onSaveDraft}
              disabled={busy || matching}
              accessibilityLabel="Save draft"
            >
              <Text style={s.secondaryText}>Save draft</Text>
            </Pressable>
          ) : null}
          {draftPersisted ? (
            confirmDeleteDraft ? (
              <View>
                <Text style={s.note}>Delete the saved draft? This removes it from GradQuest.</Text>
                <Pressable
                  style={s.secondary}
                  onPress={onDeleteDraft}
                  disabled={busy || matching}
                  accessibilityLabel="Confirm delete draft"
                >
                  <Text style={s.secondaryText}>Delete draft</Text>
                </Pressable>
                <Pressable
                  style={s.secondary}
                  onPress={() => setConfirmDeleteDraft(false)}
                  disabled={busy || matching}
                  accessibilityLabel="Cancel draft deletion"
                >
                  <Text style={s.secondaryText}>Cancel</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={s.secondary}
                onPress={() => setConfirmDeleteDraft(true)}
                disabled={busy || matching}
                accessibilityLabel="Delete draft"
              >
                <Text style={s.secondaryText}>Delete draft</Text>
              </Pressable>
            )
          ) : null}
          {draftNote && draftNote !== "Saved draft" ? <Text style={s.note}>{draftNote}</Text> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PALETTE.white },
  content: { padding: 20, paddingBottom: 48 },
  back: { color: PALETTE.blue, fontWeight: "700", marginBottom: 12 },
  title: { fontSize: 24, fontWeight: "800", color: PALETTE.blueDark },
  sub: { marginTop: 4, color: PALETTE.subtext, marginBottom: 12 },
  banner: {
    marginTop: 12,
    backgroundColor: "#E8F6EE",
    color: "#0B6B3A",
    fontWeight: "800",
    padding: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
  note: { marginTop: 10, color: PALETTE.textDark, lineHeight: 20 },
  label: { marginTop: 16, fontWeight: "700", color: PALETTE.blueDark },
  input: {
    marginTop: 8,
    minHeight: 80,
    borderWidth: 1,
    borderColor: "#DCE8F2",
    borderRadius: 12,
    padding: 12,
    textAlignVertical: "top",
  },
  secondary: {
    marginTop: 16,
    alignSelf: "flex-start",
    backgroundColor: "#E6F8FF",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryText: { color: PALETTE.blueDark, fontWeight: "700" },
  primary: {
    marginTop: 16,
    backgroundColor: PALETTE.blue,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryText: { color: PALETTE.white, fontWeight: "800" },
  error: { marginTop: 12, color: "#B00020", fontWeight: "600" },
  draftCard: {
    marginTop: 18,
    borderWidth: 1,
    borderColor: PALETTE.gold,
    backgroundColor: "#FFF8E1",
    borderRadius: 12,
    padding: 14,
  },
  draftLabel: { fontWeight: "800", color: PALETTE.blueDark, marginBottom: 8 },
  draftBody: {
    color: PALETTE.textDark,
    lineHeight: 22,
    minHeight: 160,
    textAlignVertical: "top",
  },
  matchCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#DCE8F2",
    borderRadius: 12,
    padding: 12,
  },
  matchName: { fontWeight: "800", color: PALETTE.blueDark },
  matchSubtitle: { marginTop: 4, color: PALETTE.subtext, lineHeight: 20 },
  link: { marginTop: 6, color: PALETTE.blue, fontWeight: "700" },
});

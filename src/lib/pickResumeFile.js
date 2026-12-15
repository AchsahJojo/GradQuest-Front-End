import * as DocumentPicker from "expo-document-picker";

/**
 * Pick a résumé file on native (iOS/Android) via expo-document-picker.
 * Web uses pickResumeFile.web.js (native <input type="file">).
 *
 * @returns {Promise<{ canceled: true, unavailable?: boolean } | { canceled: false, name: string, mimeType: string, file?: File | null, uri?: string | null }>}
 */
export async function pickResumeFile() {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "text/plain"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) {
      return { canceled: true };
    }
    const asset = result.assets[0];
    return {
      canceled: false,
      name: asset.name || "resume",
      mimeType: asset.mimeType || "application/octet-stream",
      file: asset.file || null,
      uri: asset.uri || null,
    };
  } catch {
    return { canceled: true, unavailable: true };
  }
}

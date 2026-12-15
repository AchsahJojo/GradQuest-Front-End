/**
 * Pick a résumé file on web with a native file input.
 * Avoids Metro async chunks for expo-document-picker, which fail in the
 * static Expo web export because __loadBundleAsync is not installed.
 *
 * @returns {Promise<{ canceled: true, unavailable?: boolean } | { canceled: false, name: string, mimeType: string, file: File, uri: null }>}
 */
export function pickResumeFile() {
  if (typeof document === "undefined") {
    return Promise.resolve({ canceled: true, unavailable: true });
  }

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,text/plain,.pdf,.txt";
    input.style.display = "none";

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };

    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ canceled: true });
        return;
      }
      finish({
        canceled: false,
        name: file.name || "resume",
        mimeType: file.type || "application/octet-stream",
        file,
        uri: null,
      });
    });

    // Supported in Chromium; other browsers may only fire change or nothing.
    input.addEventListener("cancel", () => {
      finish({ canceled: true });
    });

    document.body.appendChild(input);
    input.click();
  });
}

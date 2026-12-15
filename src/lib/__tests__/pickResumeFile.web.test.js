/**
 * @jest-environment jsdom
 */
import { pickResumeFile } from "../pickResumeFile.web";

describe("pickResumeFile (web)", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  test("resolves with the selected File from a native file input", async () => {
    const file = new File(["hello"], "resume.pdf", { type: "application/pdf" });
    const promise = pickResumeFile();

    const input = document.body.querySelector('input[type="file"]');
    expect(input).toBeTruthy();
    expect(input.accept).toContain("application/pdf");

    Object.defineProperty(input, "files", {
      configurable: true,
      value: [file],
    });
    input.dispatchEvent(new Event("change"));

    await expect(promise).resolves.toEqual({
      canceled: false,
      name: "resume.pdf",
      mimeType: "application/pdf",
      file,
      uri: null,
    });
    expect(document.body.querySelector('input[type="file"]')).toBeNull();
  });

  test("resolves canceled when the dialog is dismissed without a file", async () => {
    const promise = pickResumeFile();
    const input = document.body.querySelector('input[type="file"]');
    input.dispatchEvent(new Event("cancel"));
    await expect(promise).resolves.toEqual({ canceled: true });
  });
});

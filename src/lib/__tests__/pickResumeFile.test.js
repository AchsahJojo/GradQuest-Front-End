jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

import * as DocumentPicker from "expo-document-picker";
import { pickResumeFile } from "../pickResumeFile";

describe("pickResumeFile (native)", () => {
  beforeEach(() => {
    DocumentPicker.getDocumentAsync.mockReset();
  });

  test("returns the chosen asset fields", async () => {
    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          name: "resume.pdf",
          mimeType: "application/pdf",
          uri: "file:///tmp/resume.pdf",
          file: null,
        },
      ],
    });

    await expect(pickResumeFile()).resolves.toEqual({
      canceled: false,
      name: "resume.pdf",
      mimeType: "application/pdf",
      file: null,
      uri: "file:///tmp/resume.pdf",
    });
    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith({
      type: ["application/pdf", "text/plain"],
      copyToCacheDirectory: true,
    });
  });

  test("marks upload unavailable when the picker throws", async () => {
    DocumentPicker.getDocumentAsync.mockRejectedValue(new Error("native module missing"));
    await expect(pickResumeFile()).resolves.toEqual({ canceled: true, unavailable: true });
  });
});

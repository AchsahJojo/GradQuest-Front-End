import { shouldShowTutorial, markTutorialSeen } from "../tutorial";

describe("shouldShowTutorial", () => {
  it("is false when me is missing or signed out", () => {
    expect(shouldShowTutorial(null)).toBe(false);
    expect(shouldShowTutorial(undefined)).toBe(false);
    expect(shouldShowTutorial({ authenticated: false })).toBe(false);
  });

  it("shows only when tutorialSeen is explicitly false", () => {
    expect(shouldShowTutorial({ authenticated: true, tutorialSeen: false })).toBe(
      true
    );
    expect(shouldShowTutorial({ authenticated: true, tutorialSeen: true })).toBe(
      false
    );
  });

  it("falls back to justCreated when tutorialSeen is absent", () => {
    expect(shouldShowTutorial({ authenticated: true, justCreated: true })).toBe(
      true
    );
    expect(shouldShowTutorial({ authenticated: true, justCreated: false })).toBe(
      false
    );
  });

  it("prefers tutorialSeen over justCreated", () => {
    expect(
      shouldShowTutorial({
        authenticated: true,
        tutorialSeen: true,
        justCreated: true,
      })
    ).toBe(false);
    expect(
      shouldShowTutorial({
        authenticated: true,
        tutorialSeen: false,
        justCreated: false,
      })
    ).toBe(true);
  });

  it("does not show when server fields are absent (tolerant of old Back-End)", () => {
    expect(shouldShowTutorial({ authenticated: true, userId: 1 })).toBe(false);
  });
});

describe("markTutorialSeen", () => {
  beforeEach(() => {
    global.fetch.mockReset();
  });

  it("PATCHes /api/me with tutorialSeen true", async () => {
    global.fetch.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ authenticated: true, tutorialSeen: true, userId: 9 }),
      })
    );

    const result = await markTutorialSeen();
    expect(result).toEqual({
      ok: true,
      me: { authenticated: true, tutorialSeen: true, userId: 9 },
      status: 200,
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/me$/);
    expect(options).toMatchObject({
      method: "PATCH",
      credentials: "include",
    });
    expect(JSON.parse(options.body)).toEqual({ tutorialSeen: true });
  });

  it("treats 404/405 as non-fatal so the UI can advance without Back-End", async () => {
    global.fetch.mockImplementation(() =>
      Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) })
    );
    await expect(markTutorialSeen()).resolves.toEqual({
      ok: true,
      me: null,
      status: 404,
    });
  });

  it("returns ok false on other failures", async () => {
    global.fetch.mockImplementation(() =>
      Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) })
    );
    await expect(markTutorialSeen()).resolves.toEqual({
      ok: false,
      me: null,
      status: 500,
    });
  });
});

import React from "react";
import { Platform } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import OAuthScreen from "../OAuthScreen";
import { AuthProvider, useAuth } from "../../context/AuthContext";

const mockReset = jest.fn();
const mockNavigate = jest.fn();

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ reset: mockReset, navigate: mockNavigate }),
}));

jest.mock("react-native-webview", () => ({ WebView: () => null }));

jest.mock("@expo/vector-icons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  const MockIcon = ({ name }) => React.createElement(Text, null, name);
  return { FontAwesome: MockIcon, Ionicons: MockIcon };
});

jest.mock("../../lib/api", () => ({
  __esModule: true,
  apiFetch: (path, options = {}) => global.fetch(`http://api.test${path}`, { credentials: "include", ...options }),
  setUnauthorizedHandler: () => () => {},
  default: {
    ME: "http://api.test/api/me",
    LOGOUT: "http://api.test/api/logout",
    DEV_LOGIN: "http://api.test/dev/login",
    DEV_LOGIN_ENABLED: true,
    LOGIN_GITHUB: "http://api.test/oauth2/authorization/github",
    LOGIN_DISCORD: "http://api.test/oauth2/authorization/discord",
    OAUTH_FINAL: "http://api.test/oauth2/final",
    AUTH_PROVIDERS: "http://api.test/api/auth/providers",
    AUTH_SIGNUP: "http://api.test/api/auth/signup",
    AUTH_LOGIN: "http://api.test/api/auth/login",
  },
}));

let sharedMe;
function SharedMeProbe() {
  sharedMe = useAuth().me;
  return null;
}

describe("OAuthScreen", () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    mockReset.mockClear();
    mockNavigate.mockClear();
    global.fetch.mockReset();
    Platform.OS = originalPlatformOS;
  });

  afterAll(() => {
    Platform.OS = originalPlatformOS;
  });

  const mockBackend = ({ preferencesStatus }) => {
    let signedIn = false;
    global.fetch.mockImplementation((url) => {
      if (String(url).includes("/api/auth/providers")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ providers: ["github", "discord"], devLoginAvailable: true }),
        });
      }
      if (String(url).includes("/api/logout")) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      if (url.includes("/dev/login")) {
        signedIn = true;
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      if (url.includes("/api/preferences")) {
        return Promise.resolve({ ok: preferencesStatus === 200, status: preferencesStatus, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve(signedIn ? { authenticated: true, userId: 1, name: "Dev tester" } : { authenticated: false }),
      });
    });
  };

  const renderScreen = () =>
    render(
      <AuthProvider>
        <SharedMeProbe />
        <OAuthScreen />
      </AuthProvider>
    );

  const devLogin = async () => {
    const { findByText } = renderScreen();
    fireEvent.press(await findByText("Dev login (local only)"));
    await waitFor(() => expect(mockReset).toHaveBeenCalled());
    return mockReset.mock.calls[0][0].routes[0].name;
  };

  it("shows welcome-back copy for new and returning users", async () => {
    mockBackend({ preferencesStatus: 200 });
    const { findByText } = renderScreen();
    expect(await findByText("Welcome back")).toBeTruthy();
    expect(
      await findByText(
        "Sign in to keep shortlisting programs and drafting your statement of purpose."
      )
    ).toBeTruthy();
  });

  it("on web, starts GitHub OAuth in the same tab via location.assign", async () => {
    mockBackend({ preferencesStatus: 200 });
    Platform.OS = "web";
    const assign = jest.fn();
    const previousLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...previousLocation, assign, href: previousLocation?.href || "http://localhost/" },
    });

    try {
      const { findByLabelText } = renderScreen();
      fireEvent.press(await findByLabelText("Continue with GitHub"));
      await waitFor(() =>
        expect(assign).toHaveBeenCalledWith("http://api.test/oauth2/authorization/github")
      );
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: previousLocation,
      });
    }
  });

  it("dev login updates the shared auth state and opens the dashboard for a returning user", async () => {
    mockBackend({ preferencesStatus: 200 });
    expect(await devLogin()).toBe("Tabs");
    expect(sharedMe).toMatchObject({ authenticated: true, userId: 1 });
  });

  it("sends a new user without saved preferences to intake", async () => {
    mockBackend({ preferencesStatus: 404 });
    expect(await devLogin()).toBe("ProfileIntake");
  });

  it("navigates to SignUp from Create an account", async () => {
    mockBackend({ preferencesStatus: 200 });
    const { findByText, findByLabelText } = renderScreen();
    expect(await findByText(/New to GradQuest\?/)).toBeTruthy();
    fireEvent.press(await findByLabelText("Create an account"));
    expect(mockNavigate).toHaveBeenCalledWith("SignUp");
  });

  it("signs in with email and password", async () => {
    mockBackend({ preferencesStatus: 200 });
    global.fetch.mockImplementation((url, options = {}) => {
      if (String(url).includes("/api/auth/providers")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ providers: ["github"] }),
        });
      }
      if (String(url).includes("/api/auth/login")) {
        expect(options.method).toBe("POST");
        expect(options.credentials).toBe("include");
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              authenticated: true,
              userId: 9,
              email: "user@example.com",
              name: "User",
              tutorialSeen: true,
            }),
        });
      }
      if (String(url).includes("/api/preferences")) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ authenticated: false }),
      });
    });

    const { findByLabelText, getByLabelText } = renderScreen();
    fireEvent.changeText(getByLabelText("Email"), "user@example.com");
    fireEvent.changeText(getByLabelText("Password"), "password1");
    fireEvent.press(await findByLabelText("Sign in"));

    await waitFor(() => expect(mockReset).toHaveBeenCalled());
    expect(sharedMe).toMatchObject({ authenticated: true, userId: 9 });
  });
});

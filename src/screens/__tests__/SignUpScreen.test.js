import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import SignUpScreen from "../SignUpScreen";
import { AuthProvider, useAuth } from "../../context/AuthContext";

const mockReset = jest.fn();
const mockGoBack = jest.fn();

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ reset: mockReset, goBack: mockGoBack, navigate: jest.fn() }),
}));

jest.mock("../../lib/api", () => ({
  __esModule: true,
  apiFetch: (path, options = {}) =>
    global.fetch(`http://api.test${path}`, { credentials: "include", ...options }),
  setUnauthorizedHandler: () => () => {},
  default: {
    ME: "http://api.test/api/me",
    AUTH_SIGNUP: "http://api.test/api/auth/signup",
    AUTH_LOGIN: "http://api.test/api/auth/login",
    LOGOUT: "http://api.test/api/logout",
  },
}));

let sharedMe;
function SharedMeProbe() {
  sharedMe = useAuth().me;
  return null;
}

describe("SignUpScreen", () => {
  beforeEach(() => {
    mockReset.mockClear();
    global.fetch.mockReset();
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ authenticated: false }),
    });
  });

  const renderScreen = () =>
    render(
      <AuthProvider>
        <SharedMeProbe />
        <SignUpScreen />
      </AuthProvider>
    );

  it("validates required fields before calling the API", async () => {
    const { findByText, getByText } = renderScreen();
    fireEvent.press(await findByText("Create account"));
    expect(await findByText("Name is required")).toBeTruthy();
    expect(getByText("Enter a valid email address")).toBeTruthy();
    expect(getByText("Password must be at least 8 characters")).toBeTruthy();
    expect(global.fetch.mock.calls.some((c) => String(c[0]).includes("/api/auth/signup"))).toBe(
      false
    );
  });

  it("submits signup and navigates home on success", async () => {
    global.fetch.mockImplementation((url, options = {}) => {
      if (String(url).includes("/api/auth/signup")) {
        expect(options.method).toBe("POST");
        expect(options.credentials).toBe("include");
        return Promise.resolve({
          ok: true,
          status: 201,
          json: () =>
            Promise.resolve({
              authenticated: true,
              userId: 12,
              email: "new@example.com",
              name: "New",
              tutorialSeen: false,
              justCreated: true,
            }),
        });
      }
      if (String(url).includes("/api/preferences")) {
        return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ authenticated: false }),
      });
    });

    const { findByText, getByPlaceholderText } = renderScreen();
    fireEvent.changeText(getByPlaceholderText("Your name"), "New");
    fireEvent.changeText(getByPlaceholderText("you@example.com"), "new@example.com");
    fireEvent.changeText(getByPlaceholderText("At least 8 characters"), "password1");
    fireEvent.press(await findByText("Create account"));

    await waitFor(() => expect(mockReset).toHaveBeenCalled());
    expect(mockReset.mock.calls[0][0].routes[0].name).toBe("ProfileIntake");
    expect(sharedMe).toMatchObject({ authenticated: true, userId: 12, justCreated: true });
  });

  it("shows a server error when signup conflicts with GitHub", async () => {
    global.fetch.mockImplementation((url) => {
      if (String(url).includes("/api/auth/signup")) {
        return Promise.resolve({
          ok: false,
          status: 409,
          json: () =>
            Promise.resolve({
              error: "An account with this email already exists. Sign in with GitHub instead.",
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ authenticated: false }),
      });
    });

    const { findByText, getByPlaceholderText } = renderScreen();
    fireEvent.changeText(getByPlaceholderText("Your name"), "Taken");
    fireEvent.changeText(getByPlaceholderText("you@example.com"), "taken@example.com");
    fireEvent.changeText(getByPlaceholderText("At least 8 characters"), "password1");
    fireEvent.press(await findByText("Create account"));

    expect(
      await findByText("An account with this email already exists. Sign in with GitHub instead.")
    ).toBeTruthy();
    expect(mockReset).not.toHaveBeenCalled();
  });
});

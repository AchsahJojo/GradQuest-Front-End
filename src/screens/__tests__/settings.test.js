import React from "react";
import { act, render, fireEvent, waitFor } from "@testing-library/react-native";
import SettingsScreen from "../SettingsScreen";

const mockNavigate = jest.fn();
const mockRefresh = jest.fn(() => Promise.resolve());
const mockSetMe = jest.fn();
let mockMe = null;
let mockRouteParams = {};

jest.mock("@react-navigation/native", () => {
  const React = require("react");
  return {
    useNavigation: () => ({ navigate: mockNavigate, reset: jest.fn() }),
    useRoute: () => ({ params: mockRouteParams }),
    useFocusEffect: (effect) => React.useEffect(effect, [effect]),
  };
});

jest.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    me: mockMe,
    refresh: mockRefresh,
    logout: jest.fn(),
    setMe: mockSetMe,
  }),
}));

describe("SettingsScreen", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockRefresh.mockClear();
    mockSetMe.mockClear();
    mockRouteParams = {};
    global.fetch.mockReset();
  });

  it("shows a loading label instead of 'Unknown User' before /api/me loads", () => {
    mockMe = null;
    const { getByText, queryByText } = render(<SettingsScreen />);
    expect(getByText("Loading…")).toBeTruthy();
    expect(queryByText("Unknown User")).toBeNull();
  });

  it("shows the signed-in user's name and refreshes on focus", async () => {
    mockMe = {
      authenticated: true,
      name: "Test User",
      login: "testuser",
      email: "tester@dev.local",
    };
    const { getByText } = render(<SettingsScreen />);
    expect(getByText("Test User")).toBeTruthy();
    expect(getByText("tester@dev.local")).toBeTruthy();
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  });

  it("prompts for a real email when the OAuth address is noreply", () => {
    mockMe = {
      authenticated: true,
      name: "GitHub User",
      email: "login@github.noreply",
    };
    const { getByText, getByLabelText } = render(<SettingsScreen />);
    expect(
      getByText(/Add a real email so GradQuest can send deadline reminders/)
    ).toBeTruthy();
    expect(getByLabelText("Email address")).toBeTruthy();
    expect(getByLabelText("Save email")).toBeTruthy();
  });

  it("PATCHes /api/me when saving a deliverable email", async () => {
    mockMe = {
      authenticated: true,
      name: "GitHub User",
      email: "login@github.noreply",
    };
    global.fetch.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            authenticated: true,
            email: "you@example.com",
            emailDeliverable: true,
          }),
      })
    );
    const { getByLabelText, findByText } = render(<SettingsScreen />);
    fireEvent.changeText(getByLabelText("Email address"), "you@example.com");
    fireEvent.press(getByLabelText("Save email"));

    await findByText("Email saved. Deadline reminders can go to this address.");
    const patch = global.fetch.mock.calls.find(([, o]) => o?.method === "PATCH");
    expect(patch[0]).toMatch(/\/api\/me$/);
    expect(JSON.parse(patch[1].body)).toEqual({ email: "you@example.com" });
  });

  it("email-saved confirmation disappears after about 10 seconds", async () => {
    jest.useFakeTimers();
    mockMe = {
      authenticated: true,
      name: "GitHub User",
      email: "login@github.noreply",
    };
    global.fetch.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            authenticated: true,
            email: "you@example.com",
            emailDeliverable: true,
          }),
      })
    );
    const { getByLabelText, findByText, queryByText } = render(
      <SettingsScreen />
    );
    fireEvent.changeText(getByLabelText("Email address"), "you@example.com");
    fireEvent.press(getByLabelText("Save email"));

    const note = "Email saved. Deadline reminders can go to this address.";
    expect(await findByText(note)).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(9999);
    });
    expect(queryByText(note)).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(queryByText(note)).toBeNull();

    jest.useRealTimers();
  });

  it("navigates to ProfileIntake from Adjust Preferences", async () => {
    mockMe = { authenticated: true, name: "Test User", email: "a@b.co", tutorialSeen: true };
    global.fetch.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ authenticated: true, tutorialSeen: true }),
      })
    );
    const { getByText } = render(<SettingsScreen />);
    fireEvent.press(getByText("Adjust Preferences"));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("ProfileIntake"));
  });

  it("shows the finish-setup gate only for new users arriving from the tutorial", async () => {
    mockMe = {
      authenticated: true,
      name: "New User",
      email: "a@b.co",
      tutorialSeen: false,
    };
    mockRouteParams = { tutorialMode: true };
    const { findByText } = render(<SettingsScreen />);
    expect(await findByText("Finish setup")).toBeTruthy();
    expect(
      await findByText(/Press.*Adjust Preferences.*to complete setup/)
    ).toBeTruthy();
  });

  it("does not show the finish-setup gate for returning users", () => {
    mockMe = {
      authenticated: true,
      name: "Returning",
      email: "a@b.co",
      tutorialSeen: true,
    };
    mockRouteParams = { tutorialMode: true };
    const { queryByText } = render(<SettingsScreen />);
    expect(queryByText("Finish setup")).toBeNull();
  });

  it("PATCHes tutorialSeen when finishing the tutorial via Adjust Preferences", async () => {
    mockMe = {
      authenticated: true,
      name: "New User",
      email: "a@b.co",
      tutorialSeen: false,
    };
    mockRouteParams = { tutorialMode: true };
    global.fetch.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ authenticated: true, tutorialSeen: true, userId: 3 }),
      })
    );
    const { getAllByText } = render(<SettingsScreen />);
    fireEvent.press(getAllByText("Adjust Preferences")[0]);

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("ProfileIntake"));
    const patch = global.fetch.mock.calls.find(([, o]) => o?.method === "PATCH");
    expect(patch[0]).toMatch(/\/api\/me$/);
    expect(JSON.parse(patch[1].body)).toEqual({ tutorialSeen: true });
    expect(mockSetMe).toHaveBeenCalledWith(
      expect.objectContaining({ tutorialSeen: true })
    );
  });
});

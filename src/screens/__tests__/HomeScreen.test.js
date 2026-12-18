import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import HomeScreen from "../HomeScreen";

let mockParams = {};
const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useRoute: () => ({ params: mockParams }),
}));

jest.mock("@expo/vector-icons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  const MockIcon = ({ name }) => React.createElement(Text, null, name);
  return { Feather: MockIcon, MaterialCommunityIcons: MockIcon };
});

describe("HomeScreen", () => {
  beforeEach(() => {
    mockParams = {};
    mockNavigate.mockClear();
  });

  it("shows the sign-in button without a notice by default", () => {
    const { getByText, queryByText } = render(<HomeScreen />);
    expect(getByText("Sign in")).toBeTruthy();
    expect(getByText("Create an account")).toBeTruthy();
    expect(queryByText(/session has ended/)).toBeNull();
  });

  it("tells the user their session ended when redirected after a 401", () => {
    mockParams = { sessionExpired: true };
    const { getByText } = render(<HomeScreen />);
    expect(getByText("Your session has ended. Please sign in again.")).toBeTruthy();
  });

  it("navigates to OAuth when Sign in is pressed", () => {
    const { getByLabelText } = render(<HomeScreen />);
    fireEvent.press(getByLabelText("Sign in"));
    expect(mockNavigate).toHaveBeenCalledWith("OAuth");
  });

  it("navigates to SignUp when Create an account is pressed", () => {
    const { getByLabelText } = render(<HomeScreen />);
    fireEvent.press(getByLabelText("Create an account"));
    expect(mockNavigate).toHaveBeenCalledWith("SignUp");
  });
});

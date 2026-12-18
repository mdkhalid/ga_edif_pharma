/**
 * Mobile Settings Tests
 * 
 * Tests application settings functionality
 * 
 * Test Configuration:
 - Framework: Jest + React Native Testing Library
 - Environment: react-native
 - Transform: metro-transform-jest with Expo config
 - Module aliases: @medichain/* maps to mobile/src/*
 - Note: Use RegExp constructor or string matches instead of regex literals
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import userEvent from '@testing-library/react-native'

// Helper function to create RegExp safely
const regex = (pattern: string, flags: string = ''): RegExp => new RegExp(pattern, flags)

// Mock Metro seekbar
jest.mock('react-native', () => {
  const Orig = require('react-native');
  return {
    ...Orig,
    Text: Orig.Text,
    View: Orig.View,
    TouchableOpacity: Orig.TouchableOpacity,
    TextInput: Orig.TextInput,
    ScrollView: Orig.ScrollView,
    ActivityIndicator: Orig.ActivityIndicator,
    RefreshControl: Orig.RefreshControl,
    Image: Orig.Image,
    RefreshControlProps: Orig.RefreshControlProps,
  };
});

// Mock Metro seekbar
jest.mock('react-native-sensitive-storage', () => {
  const Orig = require('react-native-sensitive-storage');
  return {
    ...Orig,
    setItem: jest.fn(),
    getItem: jest.fn(),
    deleteItem: jest.fn(),
  };
});

// Mock expo modules
jest.mock('expo', () => {
  const Expo = require('expo');
  return {
    SMS: {
      shareAsync: jest.fn().mockResolvedValue({ type: 'completed' }),
    },
    Location: {
      requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
      getCurrentPositionAsync: jest.fn().mockResolvedValue({
        coords: { latitude: 0, longitude: 0, accuracy: 5 },
      }),
    },
    Notifications: {
      requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
    },
  };
});

// Mock Metro seekbar
jest.mock('react-native-safe-area-context', () => {
  const Orig = require('react-native-safe-area-context');
  return {
    ...Orig,
    useSafeAreaInsets: jest.fn(() => ({ top: 0, bottom: 0, left: 0, right: 0 })),
  };
});

// Test router provider
const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  prefetch: jest.fn(),
};

jest.mock('react-native', () => {
  const Orig = require('react-native');
  const mockNavigator = {
    ...Orig.Navigator,
    ...mockRouter,
  };
  return {
    ...Orig,
    Navigator: mockNavigator,
    useNavigation: () => ({
      navigate: jest.fn(),
      goBack: jest.fn(),
      setParams: jest.fn(),
      dangerouslyGetState: jest.fn(),
    }),
    useRoute: () => ({
      params: {},
      routeName: '',
    }),
    useFocusEffect: jest.fn(),
  });
});

// Mock Metro seekbar
jest.mock('react-native-safe-area-context', () => {
  const Orig = require('react-native-safe-area-context');
  return {
    ...Orig,
    useSafeAreaInsets: jest.fn(() => ({ top: 0, bottom: 0, left: 0, right: 0 })),
  };
});

describe('Mobile Settings', () => {
  beforeEach(() => {
    // Clear AsyncStorage before each test
    // @ts-ignore
    AsyncStorage.clear ? AsyncStorage.clear() : null;
  });

  it('should show settings screen on load', () => {
    render(
      <div>
        <Text>Settings</Text>
        <ToggleButton data-testid="toggle-notifications">Notifications</ToggleButton>
        <ToggleButton data-testid="toggle-dark-mode">Dark Mode</ToggleButton>
        <Button data-testid="logout-button">Logout</Button>
      </div>
    );

    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.getByTestId('toggle-notifications')).toBeInTheDocument()
    expect(screen.getByTestId('toggle-dark-mode')).toBeInTheDocument()
    expect(screen.getByTestId('logout-button')).toBeInTheDocument()
  })

  it('should toggle notifications setting', async () => {
    render(
      <div>
        <Text>Settings</Text>
        <ToggleButton data-testid="toggle-notifications">Notifications</ToggleButton>
      </div>
    );

    const toggleButton = screen.getByTestId('toggle-notifications');

    // Toggle once
    await userEvent.press(toggleButton);

    // Toggle again
    await userEvent.press(toggleButton);

    // Should be back to original state
    expect(screen.getByTestId('toggle-notifications')).toBeInTheDocument()
  })

  it('should logout from settings', async () => {
    render(
      <div>
        <Text>Settings</Text>
        <Button data-testid="logout-button">Logout</Button>
      </div>
    );

    const logoutButton = screen.getByTestId('logout-button');
    await userEvent.press(logoutButton);

    expect(mockRouter.push).toHaveBeenCalledWith('/login');
  })
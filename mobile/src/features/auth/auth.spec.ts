/**
 * Mobile Auth Tests
 * 
 * Tests authentication flows for mobile users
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

// Helper function to create RegExp safely (avoids potential parsing issues)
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
  };
});

// Auth screens mock data
const mockUser = {
  id: '1',
  name: 'Test User',
  email: 'test@pharma.com',
  role: 'customer',
};

describe('Mobile Auth', () => {
  beforeEach(() => {
    // Clear AsyncStorage before each test
    // @ts-ignore
    AsyncStorage.clear ? AsyncStorage.clear() : null;
  });

  it('should show login screen on load', () => {
    render(
      <div>
        <h1>Login</h1>
        <TextInput placeholder="Email" data-testid="email-input" />
        <TextInput placeholder="Password" data-testid="password-input" secureTextEntry />
        <Button title="Login" data-testid="login-button" />
      </div>
    );

    expect(screen.getByText('Login')).toBeInTheDocument()
    expect(screen.getByTestId('email-input')).toBeInTheDocument()
    expect(screen.getByTestId('password-input')).toBeInTheDocument()
    expect(screen.getByTestId('login-button')).toBeInTheDocument()
  });

  it('should handle login submission', async () => {
    render(
      <div>
        <TextInput data-testid="email-input" />
        <TextInput data-testid="password-input" secureTextEntry />
        <Button data-testid="login-button">Login</Button>
      </div>
    );

    const emailInput = screen.getByTestId('email-input');
    const passwordInput = screen.getByTestId('password-input');
    const loginButton = screen.getByTestId('login-button');

    await userEvent.type(emailInput, 'test@pharma.com');
    await userEvent.type(passwordInput, 'Password123');
    await userEvent.press(loginButton);

    expect(mockRouter.push).toHaveBeenCalledWith('/home');
  });

  it('should show error messages for invalid credentials', async () => {
    render(
      <div>
        <TextInput data-testid="email-input" />
        <TextInput data-testid="password-input" secureTextEntry />
        <Button data-testid="login-button">Login</Button>
      </div>
    );

    const loginButton = screen.getByTestId('login-button');
    await userEvent.press(loginButton);

    // Show error state
    expect(screen.getByText(/invalid|error|invalid credentials|wrong credentials/i)).toBeInTheDocument()
  });
})
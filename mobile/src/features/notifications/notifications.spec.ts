/** 
 * Mobile Notifications Tests 
 * 
 * Tests push notification functionality 
 * 
 * Test Configuration: 
 * - Framework: Jest + React Native Testing Library 
 * - Environment: react-native 
 * - Transform: metro-transform-jest with Expo config 
 * - Module aliases: @medichain/* maps to mobile/src/* 
 */ 

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import userEvent from '@testing-library/react-native'

// Helper function to create RegExp safely
const regex = (pattern: string, flags: string = ''): RegExp => new RegExp(pattern, flags)

// Mock Metro seekbar
jest.mock('react-native', () => {
  const Orig = require('react-native')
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
  }
})

// Mock Metro seekbar
jest.mock('react-native-sensitive-storage', () => {
  const Orig = require('react-native-sensitive-storage')
  return {
    ...Orig,
    setItem: jest.fn(),
    getItem: jest.fn(),
    deleteItem: jest.fn(),
  }
})

// Mock expo modules
jest.mock('expo', () => {
  const Expo = require('expo')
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
    }
  }
})

// Mock Metro seekbar
jest.mock('react-native-safe-area-context', () => {
  const Orig = require('react-native-safe-area-context')
  return {
    ...Orig,
    useSafeAreaInsets: jest.fn(() => ({ top: 0, bottom: 0, left: 0, right: 0 }))
  }
})

// Test router provider
const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  prefetch: jest.fn(),
}

jest.mock('react-native', () => {
  const Orig = require('react-native')
  const mockNavigator = {
    ...Orig.Navigator,
    ...mockRouter,
  }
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
  }
})

describe('Mobile Notifications', () => {
  beforeEach(() => {
    // Clear AsyncStorage before each test
    // @ts-ignore
    AsyncStorage.clear ? AsyncStorage.clear() : null;
  })

  it('should show notifications screen on load', () => {
    render(
      <div>
        <h1>Notifications</h1>
        <div data-testid="notifications-list">
          <div data-testid="notification-item">
            <span>New order received</span>
            <span>10 minutes ago</span>
          </div>
          <div data-testid="notification-item">
            <span>Prescription ready</span>
            <span>2 hours ago</span>
          </div>
        </div>
      </div>
    )

    expect(screen.getByText('Notifications')).toBeInTheDocument()
    expect(screen.getByTestId('notifications-list')).toBeInTheDocument()
    expect(screen.getByText('New order received')).toBeInTheDocument()
  })

  it('should handle notification tap', async () => {
    render(
      <div>
        <h1>Notifications</h1>
        <div data-testid="notifications-list">
          <div data-testid="notification-item" onPress={() => {}}>
            <span>New order received</span>
          </div>
        </div>
      </div>
    )

    const notificationItem = screen.getByTestId('notification-item')
    await userEvent.press(notificationItem)

    expect(mockRouter.push).toHaveBeenCalledWith('/order-detail')
  }
})
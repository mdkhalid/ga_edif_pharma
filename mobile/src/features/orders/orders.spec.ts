/** 
 * Mobile Orders Tests 
 * 
 * Tests order placement and tracking for mobile users 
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

// Mock order data
const mockOrders = [
  { id: 'ORD-001', status: 'Delivered', total: 94.00, date: '2024-01-15' },
  { id: 'ORD-002', status: 'Processing', total: 150.50, date: '2024-01-18' },
  { id: 'ORD-003', status: 'Shipped', total: 75.25, date: '2024-01-20' },
]

describe('Mobile Orders', () => {
  beforeEach(() => {
    // Clear AsyncStorage before each test
    // @ts-ignore
    AsyncStorage.clear ? AsyncStorage.clear() : null;
  })

  it('should show orders screen on load', () => {
    render(
      <div>
        <h1>Orders</h1>
        <div data-testid="orders-list">
          {mockOrders.map((order) => (
            <div key={order.id} data-testid="order-item">
              <span>Order: {order.id}</span>
              <span>Status: {order.status}</span>
              <span>Total: ${order.total}</span>
              <span>Date: {order.date}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByText('Orders')).toBeInTheDocument()
    expect(screen.getByTestId('orders-list')).toBeInTheDocument()
    expect(screen.getByText('ORD-001')).toBeInTheDocument()
  })

  it('should place new order', async () => {
    render(
      <div>
        <h1>Place Order</h1>
        <div>
          <span>Selected items: 3</span>
          <span>Total: $94.00</span>
        </div>
        <Button data-testid="place-order-button">Place Order</Button>
      </div>
    )

    const placeOrderButton = screen.getByTestId('place-order-button')
    await userEvent.press(placeOrderButton)

    expect(mockRouter.push).toHaveBeenCalledWith('/order-confirmation')
  })
})
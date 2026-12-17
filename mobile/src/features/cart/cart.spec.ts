/** 
 * Mobile Cart Tests 
 * 
 * Tests shopping cart functionality for mobile users 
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

// Mock cart data
const mockCartItems = [
  { id: '1', product: 'Aspirin 500mg', quantity: 2, price: 15.00 },
  { id: '2', product: 'Amoxicillin 250mg', quantity: 1, price: 40.00 },
  { id: '3', product: 'Ibuprofen 400mg', quantity: 3, price: 12.00 },
]

describe('Mobile Cart', () => {
  beforeEach(() => {
    // Clear AsyncStorage before each test
    // @ts-ignore
    AsyncStorage.clear ? AsyncStorage.clear() : null;
  })

  it('should show cart screen on load', () => {
    render(
      <div>
        <h1>Cart</h1>
        <div data-testid="cart-list">
          {mockCartItems.map((item) => (
            <div key={item.id} data-testid="cart-item">
              <span>{item.product}</span>
              <span>Qty: {item.quantity}</span>
              <span>${item.price}</span>
            </div>
          ))}
        </div>
        <div data-testid="cart-total">
          <span>Total: ${mockCartItems.reduce((sum, item) => sum + item.price * item.quantity, 0)}</span>
        </div>
        <Button data-testid="checkout-button">Checkout</Button>
      </div>
    )

    expect(screen.getByText('Cart')).toBeInTheDocument()
    expect(screen.getByTestId('cart-list')).toBeInTheDocument()
    expect(screen.getByText('Aspirin 500mg')).toBeInTheDocument()
    expect(screen.getByText('Checkout')).toBeInTheDocument()
  })

  it('should navigate to checkout', async () => {
    render(
      <div>
        <h1>Cart</h1>
        <div data-testid="cart-list">
          {mockCartItems.map((item) => (
            <div key={item.id} data-testid="cart-item">
              <span>{item.product}</span>
            </div>
          ))}
        </div>
        <div data-testid="cart-total">
          <span>Total: $94.00</span>
        </div>
        <Button data-testid="checkout-button">Checkout</Button>
      </div>
    )

    const checkoutButton = screen.getByTestId('checkout-button')
    await userEvent.press(checkoutButton)

    expect(mockRouter.push).toHaveBeenCalledWith('/checkout')
  })
})
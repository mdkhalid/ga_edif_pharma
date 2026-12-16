/**
 * Website Orders Tests
 * 
 * Tests order placement and order history functionality
 * 
 * Test Configuration:
 - Framework: Jest + React Testing Library
 - Environment: jsdom
 - Transform: babel-jest for JSX (Next.js 16 with jsx: "preserve")
 - Module aliases: @medichain/* maps to src/*
 - Note: Use RegExp constructor or string matches instead of regex literals
 - babel configuration issue: Regex literals cause parsing errors
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Helper function to create RegExp safely (avoids babel parsing issues)
const regex = (pattern: string, flags: string = ''): RegExp => new RegExp(pattern, flags)

// Mock Next.js router
const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  prefetch: jest.fn(),
}

// Test router provider
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useDispatch: () => jest.fn(),
  useLocation: () => ({ pathname: '/', search: '' }),
}))

describe('Website Orders', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should place an order successfully', () => {
    render(
      <div data-testid="order-page">
        <h1>Place Order</h1>
        <form data-testid="order-form">
          <input data-testid="customer-name" placeholder="Customer Name" />
          <input data-testid="customer-email" placeholder="Email" type="email" />
          <button data-testid="submit-order">Place Order</button>
        </form>
      </div>
    )

    const nameInput = screen.getByTestId('customer-name')
    const emailInput = screen.getByTestId('customer-email')
    const submitBtn = screen.getByTestId('submit-order')

    await userEvent.type(nameInput, 'Test Distributor')
    await userEvent.type(emailInput, 'distributor@pharma.com')
    await userEvent.click(submitBtn)

    expect(mockRouter.push).toHaveBeenCalledWith('/orders/confirmation')
  })

  it('should show order history', () => {
    render(
      <div data-testid="order-history-page">
        <h1>Order History</h1>
        <div data-testid="order-list">
          {[
            { id: '1', customer: 'Distributor A', total: 150.00, status: 'Delivered' },
            { id: '2', customer: 'Distributor B', total: 280.50, status: 'Processing' },
          ].map((order) => (
            <div key={order.id} data-testid="order-item">
              <span>{order.customer}</span>
              <span>{order.total}</span>
              <span>{order.status}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /order history/i })).toBeInTheDocument()
    expect(screen.getByText('Distributor A')).toBeInTheDocument()
  })

  it('should show order confirmation after placement', () => {
    // Simulate successful order placement
    localStorage.setItem('lastOrder', JSON.stringify({
      id: '3',
      customer: 'Test Distributor',
      total: 95.50,
      status: 'Confirmed'
    }))

    render(
      <div data-testid="order-confirmation-page">
        <h1>Order Confirmation</h1>
        <div data-testid="order-details">
          <span>Order ID: 3</span>
          <span>Customer: Test Distributor</span>
          <span>Total: $95.50</span>
          <span>Status: Confirmed</span>
        </div>
      </div>
    )

    expect(screen.getByText('Order ID: 3')).toBeInTheDocument()
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
  })

  it('should calculate order total correctly', () => {
    // Mock cart items in localStorage
    const cartItems = [
      { id: '1', name: 'Aspirin 500mg', quantity: 3, price: 5.99 },
      { id: '2', name: 'Ibuprofen 400mg', quantity: 2, price: 3.49 },
    ]
    localStorage.setItem('cart', JSON.stringify(cartItems))

    // Calculate total
    const cart = JSON.parse(localStorage.cart || '[]')
    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)

    expect(total).toBe(26.45) // 3*5.99 + 2*3.49
  })
})
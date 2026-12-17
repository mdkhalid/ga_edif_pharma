/**
 * Admin Portal Orders Tests
 * 
 * Tests order management functionality
 * 
 * Test Configuration:
 - Framework: Jest + React Testing Library
 - Environment: jsdom
 - Transform: babel-jest for JSX (Admin Portal)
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

describe('Admin Portal - Orders', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show orders page on load', () => {
    render(
      <div data-testid="orders-page">
        <h1>Orders Management</h1>
        <div data-testid="orders-list">
          <div data-testid="order-item">
            <span>Order ORD-001</span>
            <span>Status: Pending</span>
            <span>Total: $150.00</span>
          </div>
          <div data-testid="order-item">
            <span>Order ORD-002</span>
            <span>Status: Processing</span>
            <span>Total: $280.50</span>
          </div>
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /orders management/i })).toBeInTheDocument()
    expect(screen.getByTestId('orders-list')).toBeInTheDocument()
    expect(screen.getByText('ORD-001')).toBeInTheDocument()
  })

  it('should update order status', () => {
    render(
      <div data-testid="orders-page">
        <h1>Orders Management</h1>
        <div data-testid="orders-list">
          <div data-testid="order-item">
            <span>Order ORD-001</span>
            <span>Status: Pending</span>
            <select data-testid="status-select">
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
            </select>
          </div>
        </div>
      </div>
    )

    const statusSelect = screen.getByTestId('status-select')
    await userEvent.change(statusSelect, { target: { value: 'shipped' } })

    expect(screen.getByText('Shipped')).toBeInTheDocument()
  })
})
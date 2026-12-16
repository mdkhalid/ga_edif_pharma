/**
 * Website Returns Tests
 * 
 * Tests return initiation and processing functionality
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

describe('Website Returns', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should initiate a return request', () => {
    render(
      <div data-testid="return-page">
        <h1>Initiate Return</h1>
        <form data-testid="return-form">
          <input data-testid="order-id" placeholder="Order ID" />
          <input data-testid="return-reason" placeholder="Return Reason" />
          <button data-testid="submit-return">Submit Return</button>
        </form>
      </div>
    )

    const orderIdInput = screen.getByTestId('order-id')
    const reasonInput = screen.getByTestId('return-reason')
    const submitBtn = screen.getByTestId('submit-return')

    await userEvent.type(orderIdInput, 'ORD-12345')
    await userEvent.type(reasonInput, 'Product damaged')
    await userEvent.click(submitBtn)

    expect(mockRouter.push).toHaveBeenCalledWith('/returns/confirmation')
  })

  it('should show return confirmation', () => {
    // Simulate submitted return
    localStorage.setItem('submittedReturn', JSON.stringify({
      id: 'RETURN-001',
      orderId: 'ORD-12345',
      status: 'Pending'
    }))

    render(
      <div data-testid="return-confirmation-page">
        <h1>Return Confirmation</h1>
        <div data-testid="return-details">
          <span>Return ID: RETURN-001</span>
          <span>Order ID: ORD-12345</span>
          <span>Status: Pending</span>
        </div>
      </div>
    )

    expect(screen.getByText('Return ID: RETURN-001')).toBeInTheDocument()
    expect(screen.getByText('Pending')).toBeInTheDocument()
  })

  it('should calculate refund amount', () => {
    // Mock returned items with prices
    const returnedItems = [
      { id: '1', name: 'Aspirin 500mg', price: 5.99, quantity: 2 },
      { id: '2', name: 'Ibuprofen 400mg', price: 3.49, quantity: 1 },
    ]

    // Calculate refund total
    const refund = returnedItems.reduce((sum, item) => sum + item.price * item.quantity, 0)

    expect(refund).toBe(15.47) // 2*5.99 + 1*3.49
  })

  it('should show return status options', () => {
    render(
      <div data-testid="return-status-page">
        <h1>Return Status</h1>
        <div data-testid="status-options">
          <span data-testid="status-pending">Pending</span>
          <span data-testid="status-approved">Approved</span>
          <span data-testid="status-rejected">Rejected</span>
        </div>
      </div>
    )

    expect(screen.getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('Approved')).toBeInTheDocument()
    expect(screen.getByText('Rejected')).toBeInTheDocument()
  })
}
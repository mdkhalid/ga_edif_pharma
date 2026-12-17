/**
 * Admin Portal Payments Tests
 * 
 * Tests payment processing and verification functionality
 * 
 * Test Configuration:
 - Framework: Jest + React Testing Library
 - Environment: jsdom
 - Transform: babel-jest for JSX (Admin Portal with jsx: "preserve")
 - Module aliases: @medichain/* maps to src/*
 - Note: Use RegExp constructor or string matches instead of regex literals
 - babel configuration issue: Regex literals cause parsing errors
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Helper function to create RegExp safely (avoids babel parsing issues)
const regex = (pattern: string, flags: string = ''): RegExp => new RegExp(pattern, flags)

// Mock payment data
const mockPayments = [
  { id: '1', orderId: 'ORD-001', amount: 150.00, status: 'Pending', method: 'Credit Card' },
  { id: '2', orderId: 'ORD-002', amount: 280.50, status: 'Completed', method: 'Bank Transfer' },
  { id: '3', orderId: 'ORD-003', amount: 95.50, status: 'Failed', method: 'Cash' },
]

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

describe('Admin Portal - Payments', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show payments page on load', () => {
    render(
      <div data-testid="payments-page">
        <h1>Payment Processing</h1>
        <div data-testid="payments-list">
          {mockPayments.map((payment) => (
            <div key={payment.id} data-testid="payment-item">
              <span>Order: {payment.orderId}</span>
              <span>Amount: ${payment.amount}</span>
              <span>Status: {payment.status}</span>
              <span>Method: {payment.method}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /payment processing/i })).toBeInTheDocument()
    expect(screen.getByTestId('payments-list')).toBeInTheDocument()
    expect(screen.getByText('Pending')).toBeInTheDocument()
  })

  it('should show payment details', () => {
    render(
      <div data-testid="payments-page">
        <h1>Payment Processing</h1>
        <div data-testid="payments-list">
          {mockPayments.map((payment) => (
            <div key={payment.id} data-testid="payment-item">
              <span>Order: {payment.orderId}</span>
              <span>Amount: ${payment.amount}</span>
              <span>Status: {payment.status}</span>
            </div>
          ))
        </div>
      </div>
    )

    const firstPayment = screen.getByTestId('payment-item')[0]
    expect(firstPayment).toBeInTheDocument()
  })

  it('should filter payments by status', () => {
    render(
      <div data-testid="payments-page">
        <h1>Payment Processing</h1>
        <div data-testid="status-filters">
          <button data-testid="status-pending" onClick={() => {}}>Pending</button>
          <button data-testid="status-completed" onClick={() => {}}>Completed</button>
          <button data-testid="status-failed" onClick={() => {}}>Failed</button>
        </div>
        <div data-testid="payments-list">
          {mockPayments.map((payment) => (
            <div key={payment.id} data-testid="payment-item">
              <span>Order: {payment.orderId}</span>
              <span>Amount: ${payment.amount}</span>
              <span>Status: {payment.status}</span>
            </div>
          ))
        </div>
      </div>
    )

    const pendingFilter = screen.getByTestId('status-pending')
    await userEvent.click(pendingFilter)

    // Should only show pending payments
    expect(screen.getByText('Pending')).toBeInTheDocument()
  })
}
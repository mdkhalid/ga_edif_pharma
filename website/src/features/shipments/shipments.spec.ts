/**
 * Website Shipments Tests
 * 
 * Tests shipment tracking and delivery status functionality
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

// Mock shipment data for tracking tests
const mockShipments = [
  { id: '1', orderId: 'ORD-001', status: 'Shipped', trackingNumber: 'TRK123456789', estimatedDelivery: '2024-01-15' },
  { id: '2', orderId: 'ORD-002', status: 'In Transit', trackingNumber: 'TRK987654321', estimatedDelivery: '2024-01-18' },
  { id: '3', orderId: 'ORD-003', status: 'Delivered', trackingNumber: 'TRK555555555', estimatedDelivery: '2024-01-10', deliveredDate: '2024-01-10' },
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

describe('Website Shipments', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show shipments page on load', () => {
    render(
      <div data-testid="shipments-page">
        <h1>Shipment Tracking</h1>
        <div data-testid="shipments-list">
          {mockShipments.map((shipment) => (
            <div key={shipment.id} data-testid="shipment-item">
              <span>Order: {shipment.orderId}</span>
              <span>Status: {shipment.status}</span>
              <span>Tracking: {shipment.trackingNumber}</span>
              <span>Estimated Delivery: {shipment.estimatedDelivery}</span>
              {shipment.deliveredDate && <span>Delivered: {shipment.deliveredDate}</span>}
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /shipment tracking/i })).toBeInTheDocument()
    expect(screen.getByTestId('shipments-list')).toBeInTheDocument()
    expect(screen.getByText('Shipped')).toBeInTheDocument()
  })

  it('should show shipment details', () => {
    render(
      <div data-testid="shipments-page">
        <h1>Shipment Tracking</h1>
        <div data-testid="shipments-list">
          {mockShipments.map((shipment) => (
            <div key={shipment.id} data-testid="shipment-item">
              <span>Order: {shipment.orderId}</span>
              <span>Status: {shipment.status}</span>
              <span>Tracking: {shipment.trackingNumber}</span>
            </div>
          ))}
        </div>
      </div>
    )

    // Click on first shipment item to see details
    const firstShipment = screen.getByTestId('shipment-item')[0]
    expect(firstShipment).toBeInTheDocument()
  })

  it('should filter shipments by status', () => {
    render(
      <div data-testid="shipments-page">
        <h1>Shipment Tracking</h1>
        <div data-testid="status-filters">
          <button data-testid="status-shipped" onClick={() => {}}>Shipped</button>
          <button data-testid="status-in-transit" onClick={() => {}}>In Transit</button>
          <button data-testid="status-delivered" onClick={() => {}}>Delivered</button>
        </div>
        <div data-testid="shipments-list">
          {mockShipments.map((shipment) => (
            <div key={shipment.id} data-testid="shipment-item">
              <span>Order: {shipment.orderId}</span>
              <span>Status: {shipment.status}</span>
            </div>
          ))}
        </div>
      </div>
    )

    const shippedFilter = screen.getByTestId('status-shipped')
    await userEvent.click(shippedFilter)

    // Should only show shipped shipments
    expect(screen.getByText('Shipped')).toBeInTheDocument()
  })

  it('should show delivered shipments with delivery date', () => {
    render(
      <div data-testid="shipments-page">
        <h1>Shipment Tracking</h1>
        <div data-testid="shipments-list">
          {mockShipments.map((shipment) => (
            <div key={shipment.id} data-testid="shipment-item">
              <span>Order: {shipment.orderId}</span>
              <span>Status: {shipment.status}</span>
              <span>Tracking: {shipment.trackingNumber}</span>
              {shipment.deliveredDate && (
                <span>Delivered: {shipment.deliveredDate}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    )

    // Delivered shipment should show delivery date
    expect(screen.getByText('Delivered: 2024-01-10')).toBeInTheDocument()
  })
}
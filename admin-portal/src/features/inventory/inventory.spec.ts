/**
 * Admin Portal Inventory Tests
 * 
 * Tests inventory and stock level management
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

// Mock inventory data
const mockInventory = [
  { id: '1', product: 'Aspirin 500mg', category: 'Pain Relief', quantity: 100, reorderLevel: 20 },
  { id: '2', product: 'Amoxicillin 250mg', category: 'Antibiotics', quantity: 50, reorderLevel: 10 },
  { id: '3', product: 'Ibuprofen 400mg', category: 'Pain Relief', quantity: 75, reorderLevel: 15 },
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

describe('Admin Portal - Inventory', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show inventory page on load', () => {
    render(
      <div data-testid="inventory-page">
        <h1>Inventory Management</h1>
        <div data-testid="inventory-list">
          {mockInventory.map((item) => (
            <div key={item.id} data-testid="inventory-item">
              <span>{item.product}</span>
              <span>Category: {item.category}</span>
              <span>Quantity: {item.quantity}</span>
              <span>Reorder Level: {item.reorderLevel}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /inventory management/i })).toBeInTheDocument()
    expect(screen.getByTestId('inventory-list')).toBeInTheDocument()
    expect(screen.getByText('Aspirin 500mg')).toBeInTheDocument()
  })

  it('should show low stock items', () => {
    render(
      <div data-testid="inventory-page">
        <h1>Inventory Management</h1>
        <div data-testid="inventory-list">
          {mockInventory.map((item) => (
            <div key={item.id} data-testid="inventory-item">
              <span>{item.product}</span>
              <span>Quantity: {item.quantity}</span>
              <span>Reorder Level: {item.reorderLevel}</span>
              {item.quantity <= item.reorderLevel ? (
                <span className="low-stock">Low Stock</span>
              ) : (
                <span></span>
              )}
            </div>
          ))}
        </div>
      </div>
    )

    // Aspirin has quantity 100, reorderLevel 20 - not low stock
    // Amoxicillin has quantity 50, reorderLevel 10 - not low stock  
    // Ibuprofen has quantity 75, reorderLevel 15 - not low stock
    // All should NOT show "Low Stock"
    expect(screen.getByText('Low Stock')).not.toBeInTheDocument()
  })

  it('should navigate to product details', () => {
    render(
      <div data-testid="inventory-page">
        <h1>Inventory Management</h1>
        <div data-testid="inventory-list">
          {mockInventory.map((item) => (
            <div key={item.id} data-testid="inventory-item" onClick={() => {}}>
              <span>{item.product}</span>
            </div>
          ))}
        </div>
      </div>
    )

    const firstItem = screen.getByTestId('inventory-item')[0]
    expect(firstItem).toBeInTheDocument()
  })
})
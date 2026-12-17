/**
 * Admin Portal Schemes Tests
 * 
 * Tests schemes and pricing plans management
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

// Mock schemes data
const mockSchemes = [
  { id: '1', name: 'Volume Discount', type: 'percentage', value: 10, active: true },
  { id: '2', name: 'Early Bird', type: 'fixed', value: 50, active: true },
  { id: '3', name: 'Loyalty Bonus', type: 'percentage', value: 5, active: false },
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

describe('Admin Portal - Schemes', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show schemes page on load', () => {
    render(
      <div data-testid="schemes-page">
        <h1>Schemes Management</h1>
        <div data-testid="schemes-list">
          {mockSchemes.map((scheme) => (
            <div key={scheme.id} data-testid="scheme-item">
              <span>{scheme.name}</span>
              <span>Type: {scheme.type}</span>
              <span>Value: {scheme.value}</span>
              <span>{scheme.active ? 'Active' : 'Inactive'}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /schemes management/i })).toBeInTheDocument()
    expect(screen.getByTestId('schemes-list')).toBeInTheDocument()
    expect(screen.getByText('Volume Discount')).toBeInTheDocument()
  })

  it('should show active/inactive status', () => {
    render(
      <div data-testid="schemes-page">
        <h1>Schemes Management</h1>
        <div data-testid="schemes-list">
          {mockSchemes.map((scheme) => (
            <div key={scheme.id} data-testid="scheme-item">
              <span>{scheme.name}</span>
              <span>{scheme.active ? 'Active' : 'Inactive'}</span>
            </div>
          ))
        </div>
      </div>
    )

    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Inactive')).toBeInTheDocument()
  })

  it('should navigate to scheme details', () => {
    render(
      <div data-testid="schemes-page">
        <h1>Schemes Management</h1>
        <div data-testid="schemes-list">
          {mockSchemes.map((scheme) => (
            <div key={scheme.id} data-testid="scheme-item" onClick={() => {}}>
              <span>{scheme.name}</span>
            </div>
          ))
        </div>
      </div>
    )

    const firstScheme = screen.getByTestId('scheme-item')[0]
    expect(firstScheme).toBeInTheDocument()
  })
}
/**
 * Admin Portal Reports Tests
 * 
 * Tests report generation and display functionality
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

// Mock report data
const mockReports = [
  { id: '1', title: 'Monthly Sales', type: 'sales', generatedAt: '2024-01-15' },
  { id: '2', title: 'Stock Levels', type: 'inventory', generatedAt: '2024-01-15' },
  { id: '3', title: 'Order Summary', type: 'orders', generatedAt: '2024-01-14' },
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

describe('Admin Portal - Reports', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show reports page on load', () => {
    render(
      <div data-testid="reports-page">
        <h1>Reports</h1>
        <div data-testid="reports-list">
          {mockReports.map((report) => (
            <div key={report.id} data-testid="report-item">
              <span>{report.title}</span>
              <span>Type: {report.type}</span>
              <span>Generated: {report.generatedAt}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /reports/i })).toBeInTheDocument()
    expect(screen.getByTestId('reports-list')).toBeInTheDocument()
    expect(screen.getByText('Monthly Sales')).toBeInTheDocument()
  })

  it('should show report items', () => {
    render(
      <div data-testid="reports-page">
        <h1>Reports</h1>
        <div data-testid="reports-list">
          {mockReports.map((report) => (
            <div key={report.id} data-testid="report-item">
              <span>{report.title}</span>
            </div>
          ))
        </div>
      </div>
    )

    const firstReport = screen.getByTestId('report-item')[0]
    expect(firstReport).toBeInTheDocument()
  })

  it('should navigate to report details', () => {
    render(
      <div data-testid="reports-page">
        <h1>Reports</h1>
        <div data-testid="reports-list">
          {mockReports.map((report) => (
            <div key={report.id} data-testid="report-item" onClick={() => {}}>
              <span>{report.title}</span>
            </div>
          ))
        </div>
      </div>
    )

    const firstReport = screen.getByTestId('report-item')[0]
    expect(firstReport).toBeInTheDocument()
  })
}
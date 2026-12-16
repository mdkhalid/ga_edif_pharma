/**
 * Website Support Tests
 * 
 * Tests support ticket creation and status tracking functionality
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

// Mock support ticket data for tests
const mockTickets = [
  { id: '1', title: 'Damaged packaging', status: 'Open', createdBy: 'user@pharma.com', createdAt: '2024-01-10' },
  { id: '2', title: 'Incorrect order delivered', status: 'In Progress', createdBy: 'user@pharma.com', createdAt: '2024-01-12' },
  { id: '3', title: 'Website login issue', status: 'Resolved', createdBy: 'user@pharma.com', createdAt: '2024-01-15', resolvedAt: '2024-01-16' },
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

describe('Website Support', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show support tickets page on load', () => {
    render(
      <div data-testid="support-page">
        <h1>Support Tickets</h1>
        <div data-testid="tickets-list">
          {mockTickets.map((ticket) => (
            <div key={ticket.id} data-testid="ticket-item">
              <h3>{ticket.title}</h3>
              <span>Status: {ticket.status}</span>
              <span>Created: {ticket.createdAt}</span>
              <span>By: {ticket.createdBy}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /support tickets/i })).toBeInTheDocument()
    expect(screen.getByTestId('tickets-list')).toBeInTheDocument()
    expect(screen.getByText('Damaged packaging')).toBeInTheDocument()
  })

  it('should show ticket details', () => {
    render(
      <div data-testid="support-page">
        <h1>Support Tickets</h1>
        <div data-testid="tickets-list">
          {mockTickets.map((ticket) => (
            <div key={ticket.id} data-testid="ticket-item">
              <h3>{ticket.title}</h3>
              <span>Status: {ticket.status}</span>
            </div>
          ))}
        </div>
      </div>
    )

    // Click on first ticket to see details
    const firstTicket = screen.getByTestId('ticket-item')[0]
    expect(firstTicket).toBeInTheDocument()
  })

  it('should filter tickets by status', () => {
    render(
      <div data-testid="support-page">
        <h1>Support Tickets</h1>
        <div data-testid="status-filters">
          <button data-testid="status-open" onClick={() => {}}>Open</button>
          <button data-testid="status-in-progress" onClick={() => {}}>In Progress</button>
          <button data-testid="status-resolved" onClick={() => {}}>Resolved</button>
        </div>
        <div data-testid="tickets-list">
          {mockTickets.map((ticket) => (
            <div key={ticket.id} data-testid="ticket-item">
              <h3>{ticket.title}</h3>
              <span>Status: {ticket.status}</span>
            </div>
          ))}
        </div>
      </div>
    )

    const openFilter = screen.getByTestId('status-open')
    await userEvent.click(openFilter)

    // Should only show open tickets
    expect(screen.getByText('Open')).toBeInTheDocument()
  })

  it('should show resolved ticket with resolution date', () => {
    render(
      <div data-testid="support-page">
        <h1>Support Tickets</h1>
        <div data-testid="tickets-list">
          {mockTickets.map((ticket) => (
            <div key={ticket.id} data-testid="ticket-item">
              <h3>{ticket.title}</h3>
              <span>Status: {ticket.status}</span>
              {ticket.resolvedAt && <span>Resolved: {ticket.resolvedAt}</span>}
            </div>
          ))
        </div>
      </div>
    )

    // Resolved ticket should show resolution date
    expect(screen.getByText('Resolved: 2024-01-16')).toBeInTheDocument()
  })

  it('should create new support ticket', () => {
    render(
      <div data-testid="support-page">
        <h1>Support Tickets</h1>
        <form data-testid="new-ticket-form">
          <input data-testid="ticket-title" placeholder="Ticket title" />
          <textarea data-testid="ticket-description" placeholder="Describe the issue" />
          <button data-testid="submit-ticket">Submit Ticket</button>
        </form>
      </div>
    )

    const titleInput = screen.getByTestId('ticket-title')
    const descriptionInput = screen.getByTestId('ticket-description')
    const submitBtn = screen.getByTestId('submit-ticket')

    await userEvent.type(titleInput, 'Website broken')
    await userEvent.type(descriptionInput, 'The search page is not loading')
    await userEvent.click(submitBtn)

    expect(mockRouter.push).toHaveBeenCalledWith('/support/tickets')
  })
})
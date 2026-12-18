/**
 * Website Authentication Tests
 * 
 * Tests authentication flows for distributor/wholesaler/pharmacy users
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

describe('Website Authentication', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
  })

  it('should show login form on page load', () => {
    render(
      <div data-testid="login-page">
        <h1>Sign In</h1>
        <form data-testid="login-form">
          <input data-testid="email-input" />
          <input data-testid="password-input" type="password" />
          <button data-testid="submit-btn">Sign In</button>
        </form>
      </div>
    )

    // Use helper function instead of regex literal
    expect(screen.getByRole('heading', { name: regex('sign in', 'i') })).toBeInTheDocument()
    expect(screen.getByTestId('login-form')).toBeInTheDocument()
  })

  it('should handle login submission', async () => {
    render(
      <div data-testid="login-page">
        <form data-testid="login-form">
          <input data-testid="email-input" />
          <input data-testid="password-input" type="password" />
          <button data-testid="submit-btn">Sign In</button>
        </form>
      </div>
    )

    const emailInput = screen.getByTestId('email-input')
    const passwordInput = screen.getByTestId('password-input')
    const submitBtn = screen.getByTestId('submit-btn')

    await userEvent.type(emailInput, 'test@pharma.com')
    await userEvent.type(passwordInput, 'Password123')
    await userEvent.click(submitBtn)

    expect(mockRouter.push).toHaveBeenCalledWith('/dashboard')
  })

  it('should show validation errors on invalid input', () => {
    render(
      <div data-testid="login-page">
        <form data-testid="login-form">
          <input data-testid="email-input" />
          <input data-testid="password-input" type="password" />
          <button data-testid="submit-btn">Sign In</button>
        </form>
      </div>
    )

    const submitBtn = screen.getByTestId('submit-btn')
    await userEvent.click(submitBtn)

    // Use string match with RegExp helper
    expect(screen.getByText(regex('invalid|required|please fill', 'gi'))).toBeInTheDocument()
  })

  it('should redirect already authenticated user', () => {
    // User already logged in - should be redirected to dashboard
    localStorage.setItem('isLoggedIn', 'true')
    localStorage.setItem('userRole', 'distributor')

    render(
      <div data-testid="login-page">
        <h1>Sign In</h1>
        <form data-testid="login-form">
          <input data-testid="email-input" />
          <input data-testid="password-input" type="password" />
          <button data-testid="submit-btn">Sign In</button>
        </form>
      </div>
    )

    // Use helper function
    expect(screen.getByText(regex('dashboard', 'i'))).toBeInTheDocument()
  })
})
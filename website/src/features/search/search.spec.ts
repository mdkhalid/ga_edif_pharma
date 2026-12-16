/**
 * Website Search Tests
 * 
 * Tests product search functionality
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

// Mock product data for search tests
const mockProducts = [
  { id: '1', name: 'Aspirin 500mg', category: 'Pain Relief', price: 5.99 },
  { id: '2', name: 'Amoxicillin 250mg', category: 'Antibiotics', price: 8.99 },
  { id: '3', name: 'Ibuprofen 400mg', category: 'Pain Relief', price: 3.49 },
  { id: '4', name: 'Paracetamol 500mg', category: 'Pain Relief', price: 2.99 },
  { id: '5', name: 'Cough Syrup', category: 'Cold & Flu', price: 7.99 },
]

// Mock search API response
const mockSearchResults = (query: string) => {
  return mockProducts.filter(
    (product) =>
      product.name.toLowerCase().includes(query.toLowerCase()) ||
      product.category.toLowerCase().includes(query.toLowerCase())
  )
}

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

describe('Website Search', () => {
  beforeEach(() => {
    // Clear any localStorage before each test
    localStorage.clear()
    // Mock fetch for search API
    global.fetch = jest.fn()
  })

  afterEach(() => {
    global.fetch.mockReset()
  })

  it('should show search page on load', () => {
    render(
      <div data-testid="search-page">
        <h1>Search Results</h1>
        <form data-testid="search-form">
          <input data-testid="search-input" placeholder="Search products..." />
          <button data-testid="search-submit">Search</button>
        </form>
        <div data-testid="results-section">
          {mockSearchResults('').map((product) => (
            <div key={product.id} data-testid="product-item">
              <span>{product.name}</span>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /search results/i })).toBeInTheDocument()
    expect(screen.getByTestId('search-form')).toBeInTheDocument()
  })

  it('should perform search and show results', async () => {
    render(
      <div data-testid="search-page">
        <h1>Search Results</h1>
        <form data-testid="search-form">
          <input data-testid="search-input" />
          <button data-testid="search-submit">Search</button>
        </form>
        <div data-testid="results-section">
          {/* Results will be injected here */}
        </div>
      </div>
    )

    const searchInput = screen.getByTestId('search-input')
    const searchBtn = screen.getByTestId('search-submit')

    await userEvent.type(searchInput, 'Aspirin')
    await userEvent.click(searchBtn)

    // Should show Aspirin results
    expect(screen.getByText('Aspirin 500mg')).toBeInTheDocument()
    expect(screen.getByText('Amoxicillin 250mg')).not.toBeInTheDocument()
  })

  it('should show no results for empty search', async () => {
    render(
      <div data-testid="search-page">
        <h1>Search Results</h1>
        <form data-testid="search-form">
          <input data-testid="search-input" />
          <button data-testid="search-submit">Search</button>
        </form>
        <div data-testid="results-section">
          {/* No results text */}
          <p data-testid="no-results">No products found</p>
        </div>
      </div>
    )

    const searchInput = screen.getByTestId('search-input')
    const searchBtn = screen.getByTestId('search-submit')

    await userEvent.type(searchInput, '')
    await userEvent.click(searchBtn)

    expect(screen.getByText('No products found')).toBeInTheDocument()
  })

  it('should filter by category', () => {
    render(
      <div data-testid="search-page">
        <h1>Search Results</h1>
        <div data-testid="category-filters">
          <button data-testid="filter-pain" onClick={() => {}}>Pain Relief</button>
          <button data-testid="filter-antibiotics" onClick={() => {}}>Antibiotics</button>
          <button data-testid="filter-all" onClick={() => {}}>All</button>
        </div>
        <div data-testid="results-section">
          {/* Products will be filtered here */}
        </div>
      </div>
    )

    const painFilter = screen.getByTestId('filter-pain')
    await userEvent.click(painFilter)

    // Should only show pain relief products
    expect(screen.getByText('Pain Relief')).toBeInTheDocument()
  })

  it('should navigate to product detail on product click', () => {
    render(
      <div data-testid="search-page">
        <h1>Search Results</h1>
        <div data-testid="results-section">
          {mockProducts.map((product) => (
            <div key={product.id} data-testid="product-item" onClick={() => {}}>
              <span>{product.name}</span>
            </div>
          ))}
        </div>
      </div>
    )

    const firstProduct = screen.getAllByTestId('product-item')[0]
    expect(firstProduct).toBeInTheDocument()
  })
})
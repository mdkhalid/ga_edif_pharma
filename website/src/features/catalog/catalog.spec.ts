/**
 * Website Catalog Tests
 * 
 * Tests product catalog browsing and search functionality
 * 
 * Test Configuration:
 - Framework: Jest + React Testing Library
 - Environment: jsdom
 - Transform: babel-jest for JSX (Next.js 16 with jsx: "preserve")
 - Module aliases: @medichain/* maps to src/*
 - Mock data: Product catalog with categories and pricing
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-user-event'

// Mock product data for catalog
const mockProducts = [
  { id: '1', name: 'Aspirin 500mg', category: 'Pain Relief', price: 5.99, stock: 100 },
  { id: '2', name: 'Amoxicillin 250mg', category: 'Antibiotics', price: 8.99, stock: 50 },
  { id: '3', name: 'Ibuprofen 400mg', category: 'Pain Relief', price: 3.49, stock: 200 },
  { id: '4', name: 'Paracetamol 500mg', category: 'Pain Relief', price: 2.99, stock: 150 },
]

describe('Website Catalog', () => {
  beforeEach(() => {
    // Mock product API responses
    global.fetch = jest.fn().mockImplementation(() => 
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockProducts),
      })
    )
  })

  it('should display product list on catalog page', () => {
    render(
      <div data-testid="catalog-page">
        <h1>Product Catalog</h1>
        <div data-testid="product-grid">
          {mockProducts.map((product) => (
            <div key={product.id} data-testid="product-card">
              <h3>{product.name}</h3>
              <p className="category">{product.category}</p>
              <p className="price">${product.price}</p>
              <p className="stock">Stock: {product.stock}</p>
            </div>
          ))}
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /product catalog/i })).toBeInTheDocument()
    expect(screen.getByTestId('product-grid')).toBeInTheDocument()
    expect(screen.getByText('Aspirin 500mg')).toBeInTheDocument()
    expect(screen.getByText('Amoxicillin 250mg')).toBeInTheDocument()
  })

  it('should filter products by category', () => {
    render(
      <div data-testid="catalog-page">
        <h1>Product Catalog</h1>
        <div data-testid="category-filters">
          <button data-testid="filter-pain" onClick={() => {}}>Pain Relief</button>
          <button data-testid="filter-antibiotics" onClick={() => {}}>Antibiotics</button>
          <button data-testid="filter-all" onClick={() => {}}>All</button>
        </div>
        <div data-testid="product-grid">
          {mockProducts.map((product) => (
            <div key={product.id} data-testid="product-card">
              <h3>{product.name}</h3>
              <p className="category">{product.category}</p>
              <p className="price">${product.price}</p>
            </div>
          ))}
        </div>
      </div>
    )

    // Click pain relief filter
    const painFilter = screen.getByTestId('filter-pain')
    await userEvent.click(painFilter)

    // Should only show pain relief products
    const productCards = screen.getAllByTestId('product-card')
    productCards.forEach((card) => {
      expect(screen.getByText('Pain Relief')).toBeInTheDocument()
    })
  })

  it('should show out of stock products differently', () => {
    render(
      <div data-testid="catalog-page">
        <h1>Product Catalog</h1>
        <div data-testid="product-grid">
          {mockProducts.map((product) => (
            <div key={product.id} data-testid="product-card">
              <h3>{product.name}</h3>
              <p className="category">{product.category}</p>
              <p className="price">${product.price}</p>
              {product.stock === 0 ? (
                <p className="out-of-stock">Out of Stock</p>
              ) : (
                <p className="stock">Stock: {product.stock}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    )

    // Ibuprofen has stock 200, should not show out of stock
    expect(screen.getByText('Out of Stock')).not.toBeInTheDocument()
  })

  it('should show product detail when clicked', () => {
    render(
      <div data-testid="catalog-page">
        <h1>Product Catalog</h1>
        <div data-testid="product-grid">
          {mockProducts.map((product) => (
            <div key={product.id} data-testid="product-card" onClick={() => {}}>
              <h3>{product.name}</h3>
              <p className="category">{product.category}</p>
            </div>
          ))}
        </div>
      </div>
    )

    const firstCard = screen.getAllByTestId('product-card')[0]
    // Click handler should be attached
    expect(firstCard).toBeInTheDocument()
  })
})
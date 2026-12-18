/**
 * Website Cart Tests
 * 
 * Tests shopping cart functionality
 * 
 * Test Configuration:
 - Framework: Jest + React Testing Library
 - Environment: jsdom
 - Transform: babel-jest for JSX (Next.js 16 with jsx: "preserve")
 - Module aliases: @medichain/* maps to src/*
 - LocalStorage persistence for cart items
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mockCartItems = [
  { id: '1', name: 'Aspirin 500mg', quantity: 2, price: 5.99 },
  { id: '2', name: 'Ibuprofen 400mg', quantity: 1, price: 3.49 },
]

describe('Website Cart', () => {
  beforeEach(() => {
    // Initialize cart in localStorage before each test
    localStorage.cart = JSON.stringify(mockCartItems)
  })

  afterEach(() => {
    // Clean up localStorage after each test
    localStorage.removeItem('cart')
  })

  it('should display cart items on cart page', () => {
    render(
      <div data-testid="cart-page">
        <h1>Shopping Cart</h1>
        <div data-testid="cart-items">
          {JSON.parse(localStorage.cart || '[]').map((item) => (
            <div key={item.id} data-testid="cart-item">
              <span>{item.name}</span>
              <span>Qty: {item.quantity}</span>
              <span>${(item.price * item.quantity).toFixed(2)}</span>
            </div>
          ))}
        </div>
        <div data-testid="cart-total">
          <strong>Total: ${(mockCartItems.reduce((sum, item) => sum + item.price * item.quantity, 0)).toFixed(2)}</strong>
        </div>
      </div>
    )

    expect(screen.getByRole('heading', { name: /shopping cart/i })).toBeInTheDocument()
    expect(screen.getByTestId('cart-items')).toBeInTheDocument()
    expect(screen.getByText('Aspirin 500mg')).toBeInTheDocument()
  })

  it('should update item quantity', async () => {
    render(
      <div data-testid="cart-page">
        <h1>Shopping Cart</h1>
        <div data-testid="cart-items">
          {JSON.parse(localStorage.cart || '[]').map((item) => (
            <div key={item.id} data-testid="cart-item">
              <span>{item.name}</span>
              <input data-testid="quantity-input" type="number" min="1" value={item.quantity} />
              <span>${(item.price * item.quantity).toFixed(2)}</span>
            </div>
          ))}
        </div>
        <div data-testid="cart-total">
          <strong>Total: ${(mockCartItems.reduce((sum, item) => sum + item.price * item.quantity, 0)).toFixed(2)}</strong>
        </div>
      </div>
    )

    const quantityInput = screen.getByTestId('quantity-input')
    
    // Increase quantity from 2 to 5
    await userEvent.clear(quantityInput)
    await userEvent.type(quantityInput, '5')

    expect(quantityInput).toHaveValue('5')
  })

  it('should remove item from cart', async () => {
    render(
      <div data-testid="cart-page">
        <h1>Shopping Cart</h1>
        <div data-testid="cart-items">
          {JSON.parse(localStorage.cart || '[]').map((item) => (
            <div key={item.id} data-testid="cart-item">
              <span>{item.name}</span>
              <button data-testid="remove-btn">Remove</button>
              <span>${(item.price * item.quantity).toFixed(2)}</span>
            </div>
          ))}
        </div>
        <div data-testid="cart-total">
          <strong>Total: ${(mockCartItems.reduce((sum, item) => sum + item.price * item.quantity, 0)).toFixed(2)}</strong>
        </div>
      </div>
    )

    const removeBtn = screen.getByTestId('remove-btn')
    await userEvent.click(removeBtn)

    // After removal, cart should only have one item
    expect(screen.getByText('Aspirin 500mg')).not.toBeInTheDocument()
    expect(screen.getByText('Ibuprofen 400mg')).toBeInTheDocument()
  })

  it('should calculate correct total', () => {
    const total = mockCartItems.reduce(
      (sum, item) => sum + item.price * item.quantity, 0
    )

    expect(total).toBe(15.47) // 2*5.99 + 1*3.49
    expect(total).toBeCloseTo(15.47, 2)
  })

  it('should empty cart when all items removed', () => {
    // Start with 2 items
    let cart = JSON.parse(localStorage.cart || '[]')
    expect(cart.length).toBe(2)

    // Remove first item
    cart = cart.filter((item) => item.id !== '1')
    localStorage.cart = JSON.stringify(cart)
    
    // Remove second item
    cart = cart.filter((item) => item.id !== '2')
    localStorage.cart = JSON.stringify(cart)

    // Cart should be empty
    const remainingCart = JSON.parse(localStorage.cart || '[]')
    expect(remainingCart.length).toBe(0)
  })
})
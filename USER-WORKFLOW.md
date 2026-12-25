# MediChain — User Workflow Documentation

## Overview
This document provides step-by-step user flows for both the website (buyer-facing) and admin portal (staff back-office) applications. All users can follow these workflows to login, navigate, and complete common tasks.

---

## Website (Buyer-Facing) Flows

### 1. Authentication Flow

#### Login Page (`/auth/login`)
1. Navigate to login page
2. Enter email/phone and password
3. Click "Sign In" button
4. System validates credentials via API
5. On success: redirect to dashboard or intended page
6. On failure: show error message, allow retry

#### Forgot Password (`/auth/forgot-password`)
1. Click "Forgot password?" link
2. Enter registered email/phone
3. Submit form
4. Receive password reset link via email
5. Follow link to reset password page

#### Register (`/auth/register`)
1. Click "Create account" or "Register"
2. Fill registration form (name, email/phone, password)
3. Submit form
4. Account created, redirect to login

---

### 2. Dashboard Flow

#### Dashboard (`/app/dashboard`)
1. After login, user lands on dashboard
2. Profile card shows welcome message and user status
3. Grid of 2 columns (sm screen) containing:
   - **Account card**: Shows user roles and capabilities
   - **Start ordering card**: Quick actions to browse catalogue or search by salt
4. Grid of 2 columns (sm) with quick action links:
   - Review onboarding applications
   - Process orders (shows count pending)
   - View reports (analytics & insights)
   - Onboard new suppliers

---

### 3. Product Catalogue Flow

#### Catalogue (`/products`)
1. From dashboard, click "Browse the catalogue"
2. View product listing with search functionality
3. Search by:
   - Brand name
   - Salt composition (e.g., "Paracetamol + Cetirizine")
4. Each product shows:
   - Product name
   - Schedule/class
   - Price
   - Status badge
5. Click "Add to cart" on any product
6. Navigate to cart to review

#### Salt Search (`/salt-search`)
1. From dashboard, click "Search by salt"
2. Enter salt composition (e.g., "Paracetamol + Cetirizine")
3. System automatically searches after user stops typing (300ms debounce)
4. Results show products containing all requested salts
5. Exact matches marked with success badge
6. Add desired products to cart

---

### 4. Cart Flow

#### Cart (`/cart`)
1. Click cart icon or navigate to cart page
2. View items added with quantities
3. Each item shows:
   - Product name
   - Quantity selector (plus/minus buttons)
   - Unit price and line total
4. Subtotal displayed
5. **Checkout button** proceeds to checkout

#### Checkout (`/checkout`)
1. Click "Checkout" from cart
2. Review order summary
3. Enter shipping/payment information
4. Submit order
5. Order confirmation displayed

---

### 5. Orders History Flow

#### Order History (`/orders`)
1. Navigate to order history
2. View list of past orders
3. Each order shows:
   - Order ID (first 8 digits)
   - Date placed
   - Status (Placed, Confirmed, Dispatched, Delivered, Cancelled)
   - Total amount
   - "Details" link to view full order

#### Order Detail (`/orders/[id]`)
1. Click "Details" on any order
2. View comprehensive order information:
   - Order summary
   - Items ordered
   - Status timeline
   - Transporter/tracking info
   - E-way bill and POD documents

---

### 6. Support Flow

#### Support Screen (`/support`)
1. Navigate to support section
2. View existing tickets (if any)
3. **Raise new ticket**:
   - Click "Raise a ticket" card
   - Fill subject, category, priority
   - Add description/details
   - Submit ticket
4. View ticket thread/replies
5. Add replies to ongoing tickets

---

## Admin Portal (Staff Back-Office) Flows

### 1. Authentication Flow

#### Admin Login (`/admin/login`)
1. Navigate to admin login page
2. Enter admin credentials
3. Click "Sign In"
4. Role-based access check
5. On success: redirect to dashboard

---

### 2. Admin Dashboard Flow

#### Admin Dashboard (`/admin`)
1. After admin login, show dashboard
2. Gradient background header with welcome message
3. Stats grid (4 cards in desktop, 2 in mobile):
   - **Total Orders** (with trend arrow + percentage)
   - **Active Users** (with trend arrow + percentage)
   - **Revenue** (with trend arrow + percentage)
   - **Pending Orders** (with negative trend if applicable)
4. Each stat card has:
   - Icon with gradient background
   - Label and value
   - Trend indicator (up/down with color)
5. User information displayed at top
6. Quick action cards with links to:
   - Capabilities overview
   - Quick actions (onboarding, orders, reports)
   - What comes next (phase info)

---

### 3. Catalogue Management Flow

#### Product Catalogue (`/admin/catalogue`)
1. Navigate to catalogue management
2. View product table with:
   - Product name, schedule, price
   - Status badges (Active, Low Stock, etc.)
   - Action buttons (edit, delete)
3. **Add new product**:
   - Click "Add Product" button
   - Fill product form (name, schedule, price, composition)
   - Save product
4. **Edit product**:
   - Click edit on any product
   - Modify fields in dialog form
   - Save changes

---

### 4. Orders Management Flow

#### Recent Orders (`/admin/orders`)
1. Navigate to orders management
2. View recent orders table
3. Each order shows:
   - Order ID
   - Customer info
   - Status (with color badge)
   - Total amount
   - Action buttons (view, update status)

#### Order Detail (`/admin/orders/[id]`)
1. Click on any order
2. View comprehensive order details:
   - Customer organization
   - Ordered items with quantities
   - Full status timeline
   - Documents (e-way bill, POD)
   - Payment status
   - Update status functionality

---

### 5. Users & Roles Flow

#### Users Management (`/admin/users`)
1. Navigate to users & roles management
2. View users table with:
   - Name, email/phone, role
   - Status badge (Active, Inactive)
   - Capabilities assigned
3. **User actions**:
   - Edit user role/capabilities
   - Update status (active/inactive)
   - View permission details

#### User Role Assignment
1. Select user from list
2. Assign/revoke capabilities
3. Capabilities determine:
   - Navigation menu visibility
   - Module access
   - Feature permissions

---

### 6. Settings Flow

#### Admin Settings (`/admin/settings`)
1. Navigate to settings page
2. Tabbed interface with:
   - **General settings**: Theme, notifications
   - **Security**: 2FA option, security log
   - **API integrations**: Connected services
   - **System settings**: Version info, support

#### Theme Toggle
1. Light/dark mode switch
2. Applies across entire admin portal
3. Persists in user session

#### 2FA Setup
1. Enable two-factor authentication
2. Scan QR code with authenticator app
3. Enter verification code
4. Backup codes generated
5. Required on next login

---

## Complete User Journeys

### New Buyer Journey
1. **Visit homepage** (`/`): See platform introduction
2. **Click "Get Started"**: Register account
3. **Complete registration**: Name, contact, password
4. **Verify account** (if required): Email/phone confirmation
5. **Login**: Access dashboard
6. **Set up profile**: Add company details, preferred salts
7. **Start ordering**: Browse catalogue or search by salt
8. **Add products to cart**: Select quantities
9. **Checkout**: Enter shipping and payment info
10. **Place order**: Receive order confirmation
11. **Track orders**: View order history and status
12. **Contact support**: Raise tickets for any issues

### New Admin Journey
1. **Access admin portal** (`/admin`): Login page
2. **Enter credentials**: Username and password
3. **Role-based redirect**: Based on permissions
4. **Dashboard overview**: View stats and quick actions
5. **Manage catalogue**: Add/edit products as needed
6. **Review orders**: Process and fulfill customer orders
7. **User management**: Assign roles and capabilities
8. **Check settings**: Configure system preferences
9. **Generate reports**: View analytics and insights
10. **Support tickets**: Respond to buyer inquiries

### Returning User Journey
1. **Navigate to login** or auto-login if session active
2. **Enter credentials** (if required)
3. **Resume previous activity**:
   - Buyer: Continue cart, view orders
   - Admin: Review pending tasks, continue management
4. **Update profile** if needed
5. **Start new workflow** or continue previous

---

## Navigation Summary

### Website Top Navigation
- Dashboard (landing page)
- Products (catalogue browsing)
- Cart (shopping cart)
- Support (help desk)
- My Account (profile settings)

### Admin Top Navigation
- Dashboard (main overview)
- Catalogue (product management)
- Orders (order management)
- Users & Roles (staff management)
- Settings (configuration)
- Logistics (shipping/tracking)
- Reports (analytics)
- Notifications (system alerts)

---

## Key Interaction Patterns
- **Card hover effects**: Cards lift on hover with shadow expansion
- **Nav-link underlines**: Reveal animation on hover
- **Focus-visible indicators**: Consistent focus states on all interactive elements
- **Debounced search**: API calls after typing pause (300ms)
- **Responsive design**: Adapts from mobile (1 column) to desktop (4 columns)
- **Progressive disclosure**: Complex features revealed progressively
- **Confirmation modals**: For destructive actions (delete, revoke access)

---

## Accessibility Features
- Focus-visible indicators on all interactive elements
- Color contrast suitable for long sessions
- Semantic HTML structure
- Reduced motion support (`prefers-reduced-motion`)
- Keyboard navigable throughout
- Screen reader friendly labels and descriptions

---

## Quick Test Checklist

### For Buyers
- [ ] Can register and login successfully
- [ ] Can browse products by brand
- [ ] Can search by salt composition
- [ ] Can add items to cart
- [ ] Can checkout and place orders
- [ ] Can view order history
- [ ] Can raise support tickets
- [ ] Search debounces (no API call on every keystroke)

### For Admins
- [ ] Can login with admin credentials
- [ ] Can view dashboard stats
- [ ] Can add/edit products in catalogue
- [ ] Can view and update orders
- [ ] Can manage user roles and capabilities
- [ ] Can configure settings (theme, 2FA)
- [ ] Can generate reports
- [ ] Navigation works across all sections

### For Both
- [ ] Focus-visible indicators present
- [ ] Responsive design on mobile/desktop
- [ ] Color scheme is professional and readable
- [ ] Cards have modern hover effects
- [ ] No broken links or missing components

---
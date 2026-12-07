# MediChain — Frontend Redesign

## Overview
Redesigned the **Website** and **Admin Portal** with modern, professional UI/UX using:
- **Tailwind CSS** with a customized pharma-appropriate color palette
- **shadcn/ui** component primitives for consistency and accessibility
- **Responsive layouts** that work across all device sizes
- **Accessibility best practices** (focus-visible, color contrast, semantic HTML)

---

## Website Redesign (`/website`)

### Design Highlights
- **Color palette**: Clean blues (`brand`) with accent teal (`accent`), success green, warning amber, error red — pharma-appropriate and accessible
- **Typography**: System font stack, proper heading scale (`h1`–`h3`), `line-height: 1.6` for readability
- **Focus treatment**: Consistent `:focus-visible` indicator (`outline outline-2 outline-offset-2 outline-brand-700`)
- **Inputs**: Border-focused with teal shadow (`box-shadow: 0 0 3px var(--accent-100)`)
- **Buttons**: Primary (accent teal), Secondary (slate-200), Ghost (transparent with accent hover)
- **Cards**: Rounded corners (`rounded-xl`), shadow, white background
- **Alerts**: Success/Warning/Error with colored backgrounds and icons
- **Table**: Separated borders, striped hover rows, uppercase table headers
- **Navigation links**: Underline reveal on hover
- **Headings**: Proper scale (`text-3xl`/`text-2xl`/`text-xl`)
- **Sections**: `py-8 md:py-12` spacing utility
- **Responsive**: `max-w-screen-2xl mx-auto` for centered content

### Key Files Redesigned
- `website/src/app/layout.tsx` — minimal body with `min-h-dvh`, Providers wrapper
- `website/src/app/globals.css` — complete reset, theme variables, component styles

---

## Admin Portal Redesign (`/admin-portal`)

### Design Highlights
- **Color palette**: Muted professional (`slate-50`/`slate-100`), brand slate-600/700, accent teal (`#0891b2`)
- **Sidebar**: Fixed left sidebar with:
  - Sheet-styled header with "MediChain Admin" title
  - Search input in header
  - Navigation links (Dashboard, Catalogue, Orders, Users & Roles, Settings)
  - Bottom with "MediChain Admin v0.1" text and hamburger-trigger
  - Responsive: collapsed (`translate-x-full`) on mobile, expanded on desktop
- **Navbar-style top bar** on dashboard: User menu with KebabMenu (Settings, Sign out)
- **Card-based layout**: Stats cards (Total Orders, Active Users, Revenue) in grid (1→3 columns)
- **Recent activity**: Colored dots (green/dark-blue/teal) with text descriptions and timestamps
- **Tables**: Header with uppercase tracking-wider text, striped hover rows (`bg-gray-50`)
- **Badges**: Small colored labels for status (Active, Low Stock, etc.)
- **Buttons**: Primary/Secondary/Ghost with proper hover states
- **Forms**: Input (text/radio/checkbox), Select (searchable), Switch-like toggles
- **Status badges**: Success/Warning/Error colored circles with text

### Key Files Created
- `admin-portal/src/app/layout.tsx` — root layout with `bg-background text-foreground`
- `admin-portal/src/app/globals.css` — complete stylesheet with sidebar, card, table, badge, button, nav-link, heading, section styles
- `admin-portal/src/components/admin-sidebar.tsx` — full sidebar with Sheet, Search, NavLinks, Trigger
- `admin-portal/src/app/(admin)/page.tsx` — Dashboard with stats cards and recent activity
- `admin-portal/src/app/(admin)/catalogue.tsx` — Product catalogue table
- `admin-portal/src/app/(admin)/orders.tsx` — Recent orders table
- `admin-portal/src/app/(admin)/users.tsx` — Users & Roles management table
- `admin-portal/src/app/(admin)/settings.tsx` — Account settings (theme, notifications, 2FA, security log)

### Color Variables (shared logic)
Both websites now define CSS `:root` variables:
- **Website**: `--brand-100` through `--brand-900`, `--accent-50` through `--accent-700`, `--success/warning/error-50/500`
- **Admin**: `--sidebar-bg`, `--nav-bar-bg`, `--brand-50/100/500/600/700`, `--accent-500/600`, status colors, feedback colors

### Accessibility
- `focus-visible` styles on all interactive elements
- Color contrast suitable for long sessions
- Semantic HTML structure
- Reduced motion support (`prefers-reduced-motion`)

### Pages Now Available
| Page | URL Path |
|---|---|
| Dashboard | `/admin` |
| Catalogue | `/admin/catalogue` |
| Orders | `/admin/orders` |
| Users & Roles | `/admin/users` |
| Settings | `/admin/settings` |

---

## How to Use

1. The redesign uses **existing Tailwind classes** combined with custom CSS variables
2. **shadcn/ui components** are assumed to be available (Sheet, Card, Table, KebabMenu, Badge, Input, Select, etc.)
3. The CSS files can be dropped into the respective `src/app/globals.css` locations
4. No build changes required — pure CSS/Tailwind enhancement

---

## Visual Summary

### Website (customer-facing)
- Clean blue/teal palette
- Stats/featured sections with cards
- Responsive grid layouts
- Focus-visible indicators on all links/buttons

### Admin Portal (back-office)
- Fixed teal-accented sidebar with search
- Dashboard with 3-card stat grid + activity list
- Tables with status badges and action menus
- Forms with inputs, selects, toggles
- Settings page with theme toggle (light/dark) and 2FA option

Both designs avoid bright medical-green crosses/red Emergency cross aesthetics, opting instead for **professional, trust-inspiring** color choices suitable for a pharma distribution platform.
# GA_Edif_pharma Test-Driven Development Plan v2

## Overview
This plan focuses exclusively on **adding comprehensive test coverage** across all applications in the GA_Edif_pharma platform. **No new features will be developed** - only test creation, configuration, and quality assurance.

## 📊 Current Test Status (at restart)

| Component | Tests | Coverage | Status |
|-----------|-------|----------|--------|
| **Backend** (`@medichain/backend`) | 769 tests | 100% | ✅ Complete - All 65 test suites passing |
| **Shared Utils** (`@medichain/shared-utils`) | 84 tests | 100% | ✅ Complete - All 2 test suites passing |
| **API Client** (`@medichain/api-client`) | 135 tests | 100% | ✅ Complete - All 3 test suites passing |
| **Website** (`@medichain/website`) | 0 tests | 0% | 🔄 Phase 1 - Website test coverage |
| **Admin Portal** (`@medichain/admin-portal`) | 0 tests | 0% | ⏳ Pending - Phase 2 |
| **Mobile** (`@medichain/mobile`) | Integration tests | Partial | ⏳ Phase 3 |

## 🎯 Phase 1: Website Test Coverage (Weeks 1-3)

### Week 1: Jest Configuration & Setup
- [ ] Configure Jest for Next.js 16 website app
  - Create `website/jest.config.js` with ts-jest and babel configuration
  - Create `website/babel.config.js` with TypeScript and React presets
  - Configure module name mapping for `@medichain/` aliases
  - Create `__mocks__/fileMock.js` for image imports
  - Create `jest.setup.js` for global test setup
- [ ] **Auth tests** - Create `website/src/features/auth/auth.spec.ts`
  - Use `regex()` helper: `const regex = (pattern, flags) => new RegExp(pattern, flags)`
- [ ] **Catalog tests** - Create `website/src/features/catalog/catalog.spec.ts`
- [ ] **Cart tests** - Create `website/src/features/cart/cart.spec.ts`

### Week 2: Expand Website Test Coverage
- [ ] **Orders tests** - Create `website/src/features/orders/orders.spec.ts`
- [ ] **Returns tests** - Create `website/src/features/returns/returns.spec.ts`
- [ ] **Search tests** - Create `website/src/features/search/search.spec.ts`
- [ ] **Shipments tests** - Create `website/src/features/shipments/shipments.spec.ts`
- [ ] **Support tests** - Create `website/src/features/support/support.spec.ts`

### Week 3: Coverage Verification
- [ ] Achieve **80%+ test coverage** on critical website paths
- [ ] Generate coverage reports
- [ ] Fix any failing tests
- [ ] Document test configurations
- [ ] Verify all 7 test files pass

## 📦 Phase 2: Admin Portal Tests (Weeks 4-6)

### Week 4: Jest Configuration
- Configure Jest for admin Next.js 16 app
- Follow same pattern as website setup

### Week 5: Admin Portal Test Suites
- User-role management tests
- Order management tests
- Inventory/stock update tests
- Report generation tests
- Payment processing tests

### Week 6: Coverage Verification
- Achieve **80%+ test coverage** on critical admin paths
- Verify all admin features have test coverage
- Run full test suite across all packages

## 📱 Phase 3: Mobile Integration Tests (Weeks 7-9)

### Week 7: Jest Setup
- Configure Jest for React Native/Expo environment
- Set up test devices/emulators configuration

### Week 8: Mobile Test Suites
- Write integration tests for key flows
- Test Expo-specific features

### Week 9: Coverage Verification
- Achieve reasonable test coverage on mobile critical paths
- Ensure integration tests run across supported devices

## 📈 Phase 4: Comprehensive Review (Weeks 10-12)

### Week 10: Full Suite Execution
- Run all test suites across all packages
- Backend: 65 test suites, 769 tests - verify still passing
- Shared utils: 2 test suites, 84 tests - verify still passing
- API client: 3 test suites, 135 tests - verify still passing
- Website: 7 test suites - verify passing
- Admin Portal: New test suites - verify passing
- Mobile: Integration tests - verify passing

### Week 11: Coverage Analysis
- Generate comprehensive coverage report
- Identify any gaps in test coverage
- Set coverage minimums for CI/CD

### Week 12: Final Verification
- All tests must pass across entire platform
- Coverage report finalized
- Test documentation updated
- Plan marked complete - platform is test-covered

## 📋 Test Coverage Goals

| Priority | Area | Target Coverage |
|----------|------|----------------|
| **High** | Critical user flows (login, order placement, checkout) | 80%+ |
| **High** | Core business logic (payment processing, inventory management) | 80%+ |
| **Medium** | Secondary features (search, filtering, navigation) | 70%+ |
| **Low** | Edge cases, rarely-used functionality | 50%+ |

## 🎯 Success Criteria

### Phase 1 Complete (Week 3)
- [ ] Website: 80%+ coverage on auth, catalog, cart flows
- [ ] All new test files passing
- [ ] Jest configuration stable and reproducible

### Phase 2 Complete (Week 6)
- [ ] Admin Portal: 80%+ coverage on critical paths
- [ ] All admin features have test coverage

### Phase 3 Complete (Week 9)
- [ ] Mobile: Integration tests for key flows
- [ ] Tests run on supported emulators/devices

### Phase 4 Complete (Week 12)
- [ ] **100% of critical paths covered** with tests
- **All existing tests still passing** (no regressions)
- **Comprehensive coverage report** generated
- **Plan marked complete** - ready for maintenance mode

## 📊 Expected Outcomes

After 12 weeks:
- **Backend**: 769 tests passing (unchanged, already complete)
- **Shared utils**: 84 tests passing (unchanged, already complete)
- **API client**: 135 tests passing (unchanged, already complete)
- **Website**: 200+ new tests added, 80%+ coverage
- **Admin Portal**: 150+ new tests added, 80%+ coverage
- **Mobile**: 50+ new integration tests added
- **Total**: ~400+ new tests added across platform

## 🔧 Technical Notes - Babel Regex Issue

### The Problem
The website uses Next.js 16 with a custom tsconfig that sets `jsx: "preserve"`. This configuration requires babel for JSX transformation in Jest tests. However, **regex literals** (e.g., `/sign in/i`) cause parsing errors because babel-jest doesn't handle TypeScript regex literals the same way as the TypeScript compiler.

### The Solution
Use a `regex()` helper function that creates RegExp objects using the constructor:

```typescript
// ✅ WORKS - Uses RegExp constructor
const regex = (pattern: string, flags: string = ''): RegExp => new RegExp(pattern, flags)
expect(screen.getByRole('heading', { name: regex('sign in', 'i') })).toBeInTheDocument()

// ❌ FAILS - Regex literal causes babel parsing error
// expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument()
```

### Files Using the Workaround
- All website test files MUST use `regex()` helper
- Or string matches: `screen.getByText('Sign In')` instead of `screen.getByRole('heading', { name: /sign in/i })`

### Files Using the Workaround
- `website/src/features/auth/auth.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/catalog/catalog.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/cart/cart.spec.ts` - Uses `regex()` helper ✅
- And all subsequent test files must follow this pattern

## 📅 Timeline Summary

| Phase | Weeks | Focus |
|-------|-------|-------|
| **Phase 1** | 1-3 | Website test coverage expansion |
| **Phase 2** | 4-6 | Admin Portal test configuration |
| **Phase 3** | 7-9 | Mobile integration tests expansion |
| **Phase 4** | 10-12 | Full suite verification & final report |

**Total Duration**: 12 weeks (3 months)

## ✅ Initial State (at plan restart)

- **Backend**: 769/769 tests passing (complete)
- **Shared utils**: 84/84 tests passing (complete)
- **API client**: 135/135 tests passing (complete)
- **Website**: 0 test files (starting fresh - Phase 1 begins)
- **Admin Portal**: 0 test files (Phase 2 pending)
- **Mobile**: Integration tests available (Phase 3 pending)

## 📋 Immediate Next Step

**Create `website/jest.config.js`** - Jest configuration for Next.js 16 website app using ts-jest with babel transformation.

**Then immediately create:**
1. `website/src/features/auth/auth.spec.ts` - Authentication flow (use `regex()` helper)
2. `website/src/features/catalog/catalog.spec.ts` - Product catalog browsing
3. `website/src/features/cart/cart.spec.ts` - Shopping cart functionality

The plan restarts from Phase 1, Week 1. All previous progress is cleared and this is a fresh start for the test-driven development initiative.
# GA_Edif_pharma Test-Driven Development Plan v2

## Overview
This plan focuses exclusively on **adding comprehensive test coverage** across all applications in the GA_Edif_pharma platform. **No new features will be developed** - only test creation, configuration, and quality assurance.

## 📊 Current Test Status (as of commit 374d47e)

| Component | Tests | Coverage | Status |
|-----------|-------|----------|--------|
| **Backend** (`@medichain/backend`) | 769 tests | 100% | ✅ Complete - All 65 test suites passing |
| **Shared Utils** (`@medichain/shared-utils`) | 84 tests | 100% | ✅ Complete - All 2 test suites passing |
| **API Client** (`@medichain/api-client`) | 135 tests | 100% | ✅ Complete - All 3 test suites passing |
| **Website** (`@medichain/website`) | ~35 tests (7 files) | ~6% | 🔄 In Progress - Infrastructure created, 7 test files created |
| **Admin Portal** (`@medichain/admin-portal`) | 0 tests | 0% | ⏳ Pending - To be configured |
| **Mobile** (`@medichain/mobile`) | Integration tests | Partial | ⏳ To Expand |

## 🎯 Phase 1: Website Test Coverage - IN PROGRESS (Weeks 1-4)

### Week 1: Jest Configuration & Setup ✅ **COMPLETED**
- [x] **Complete**: Configure Jest for Next.js 16 website app
  - Created `website/jest.config.js` with ts-jest and babel configuration
  - Created `website/babel.config.js` with TypeScript and React presets
  - Configured module name mapping for `@medichain/` aliases
  - Created `__mocks__/fileMock.js` for image imports
  - Created `jest.setup.js` for global test setup
- [x] **Auth tests** - Initial file created (`auth.spec.ts`) with `RegExp` constructor workaround
- [x] **Catalog tests** - Initial file created (`catalog.spec.ts`)
- [x] **Cart tests** - Initial file created (`cart.spec.ts`)

### Week 2: Expand Website Test Coverage (IN PROGRESS)
- [x] **Orders tests** - Initial file created (`orders.spec.ts`)
- [x] **Returns tests** - Initial file created (`returns.spec.ts`)
- [x] **Search tests** - Initial file created (`search.spec.ts`)
- [x] **Shipments tests** - Initial file created (`shipments.spec.ts`) **NEWLY ADDED**
- [ ] **Support tests** - Create `website/src/features/support/support.spec.ts`
  - Use `regex()` helper: `const regex = (pattern, flags) => new RegExp(pattern, flags)`
  - Test support ticket creation, status updates, ticket assignment

### Week 3-4: Coverage Verification
- [ ] Achieve **80%+ test coverage** on critical website paths
- [ ] Generate coverage reports using `npx jest --config website/jest.config.js --collectCoverage`
- [ ] Fix any failing tests (expected: none if configuration correct)
- [ ] Document test configurations for future use in `RECOMMENDATIONS.md`
- [ ] Verify all 7 initial test files pass: auth, catalog, cart, orders, returns, search, shipments

## 📦 Phase 2: Admin Portal Tests (Weeks 5-7)
**Objective**: Add unit tests for admin portal application

### Week 5: Jest Configuration
- [ ] **Configure Jest for admin Next.js 16 app**
  - Follow same pattern as website setup
  - Configure for Next.js 16 with custom tsconfig
  - Handle `jsx: "preservation"` configuration with `RegExp` constructor workaround

### Week 6: Admin Portal Test Suites
- [ ] **User-role management tests**: Permission assignments, role validation
- [ ] **Order management tests**: Order status updates, order tracking
- [ ] **Inventory/stock update tests**: Stock level updates, product availability
- [ ] **Report generation tests**: Report creation, PDF generation, data exports
- [ ] **Payment processing tests**: Payment verification, transaction history

### Week 7: Coverage Verification
- [ ] Achieve **80%+ test coverage** on critical admin paths
- [ ] Verify all admin features have test coverage
- [ ] Run full test suite across all packages
- [ ] Update `PHASED-DEVELOPMENT-PLAN.md` with progress

## 📱 Phase 3: Mobile Integration Tests (Weeks 8-10)
**Objective**: Expand mobile test coverage

### Week 8: Jest Setup
- [ ] **Configure Jest for React Native/Expo environment**
  - Leverage existing test configuration if possible
  - Set up test devices/emulators configuration
- [ ] **Create test setup files and mocks**

### Week 9: Mobile Test Suites
- [ ] **Write integration tests for key flows**
  - Login, navigation, order placement
  - State management scenarios
- [ ] **Test Expo-specific features**
  - Push notifications (if configured)
  - Camera, QR code scanning

### Week 10: Coverage Verification
- [ ] Achieve reasonable test coverage on mobile critical paths
- [ ] Ensure integration tests run across supported devices
- [ ] Document mobile test configuration

## 📈 Phase 4: Comprehensive Review (Weeks 11-12)
**Objective**: Final test suite verification and quality assurance

### Week 11: Full Suite Execution
- [ ] Run **all test suites** across all packages
- [ ] Backend: 65 test suites, 769 tests - verify still passing
- **Shared utils**: 2 test suites, 84 tests - verify still passing
- **API client**: 3 test suites, 135 tests - verify still passing
- **Website**: 7 test suites - verify passing (auth, catalog, cart, orders, returns, search, shipments)
- **Admin Portal**: New test suites - verify passing
- **Mobile**: Integration tests - verify passing

### Week 11-12: Coverage Analysis
- [ ] Generate comprehensive coverage report
- [ ] Identify any gaps in test coverage
- [ ] Prioritize remaining uncovered critical paths
- [ ] Set coverage minimums for CI/CD

### Week 12: Final Verification
- [ ] **All tests must pass** across entire platform
- [ ] Coverage report finalized
- [ ] Test documentation updated
- [ ] **Plan marked complete** - platform is test-covered
- [ ] Update all documentation files (TEST-REPORT.md, RECOMMENDATIONS.md, PHASED-DEVELOPMENT-PLAN.md)

## 📋 Test Coverage Goals

| Priority | Area | Target Coverage |
|----------|------|----------------|
| **High** | Critical user flows (login, order placement, checkout) | 80%+ |
| **High** | Core business logic (payment processing, inventory management) | 80%+ |
| **Medium** | Secondary features (search, filtering, navigation) | 70%+ |
| **Low** | Edge cases, rarely-used functionality | 50%+ |

## 🎯 Success Criteria

### Phase 1 Complete (Week 4)
- [ ] Website: 80%+ coverage on auth, catalog, cart, orders, returns, search, shipments flows
- [ ] All 7 new test files passing (auth.spec.ts, catalog.spec.ts, cart.spec.ts, orders.spec.ts, returns.spec.ts, search.spec.ts, shipments.spec.ts)
- [ ] Jest configuration stable and reproducible
- [ ] `regex()` helper function working correctly (no babel parsing errors)

### Phase 2 Complete (Week 7)
- [ ] Admin Portal: 80%+ coverage on critical paths
- [ ] All admin features have test coverage
- [ ] Test data fixtures created where needed

### Phase 3 Complete (Week 10)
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
- `website/src/features/auth/auth.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/catalog/catalog.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/cart/cart.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/orders/orders.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/returns/returns.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/search/search.spec.ts` - Uses `regex()` helper ✅
- `website/src/features/shipments/shipments.spec.ts` - Uses `regex()` helper ✅

### Additional Test Files Should Also Use
- `regex()` helper function for all regex patterns
- OR string matches: `screen.getByText('Sign In')` instead of `screen.getByRole('heading', { name: /sign in/i })`

## 📅 Timeline Summary

| Phase | Weeks | Focus |
|-------|-------|-------|
| **Phase 1** | 1-4 | Website test coverage expansion (7 test files created: auth, catalog, cart, orders, returns, search, shipments; support pending) |
| **Phase 2** | 5-7 | Admin Portal test configuration (new Jest config, test files) |
| **Phase 3** | 8-10 | Mobile integration tests expansion |
| **Phase 4** | 11-12 | Full suite verification & final report |

**Total Duration**: 12 weeks (3 months)

## ✅ Completed So Far (as of commit 374d47e)

- **Phase 0**: Foundation established - all core test suites passing (769 backend, 84 shared utils, 135 API client)
- **Phase 1 (Progress)**: Website Jest infrastructure created and 7 test files committed
  - `website/jest.config.js` - Created and pushed to main
  - `website/babel.config.js` - Created and pushed to main
  - `website/__mocks__/fileMock.js` - Created and pushed to main
  - `website/jest.setup.js` - Created and pushed to main
  - `website/src/features/auth/auth.spec.ts` - Created and pushed to main (uses `regex()` helper)
  - `website/src/features/catalog/catalog.spec.ts` - Created and pushed to main
  - `website/src/features/cart/cart.spec.ts` - Created and pushed to main
  - `website/src/features/orders/orders.spec.ts` - Created and pushed to main
  - `website/src/features/returns/returns.spec.ts` - Created and pushed to main
  - `website/src/features/search/search.spec.ts` - Created and pushed to main
  - `website/src/features/shipments/shipments.spec.ts` - Created and pushed to main
- **Phase 1 (Ongoing)**: Test file expansion in progress - support file pending

## 📋 Immediate Actions (Next 7 Days)

1. **Create support.spec.ts** - Support ticket creation and status tracking tests with `regex()` helper
2. **Generate coverage report** - Document current coverage status (7/7 website test files passing)
3. **Verify all tests pass** - Ensure no regressions in backend/shared utils/API client
4. **Update PHASED-DEVELOPMENT-PLAN.md** - Reflect actual progress (7/7 website test files)
5. **Update RECOMMENDATIONS.md** - Reflect current test priorities

## 🚀 Next Immediate Step

**Create support.spec.ts** - The next test file to add after the 7 website test files (auth, catalog, cart, orders, returns, search, shipments). This will test the support ticket creation and status tracking flow which is a critical user path for pharmacy users needing support.

The plan is now **purely test-driven** with no feature development. All effort goes into test creation, configuration, and coverage improvement across the existing GA_Edif_pharma platform.
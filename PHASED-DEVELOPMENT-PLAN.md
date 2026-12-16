# GA_Edif_pharma Test-Driven Development Plan

## Overview
This plan focuses exclusively on **adding comprehensive test coverage** across all applications in the GA_Edif_pharma platform. **No new features will be developed** - only test creation, configuration, and quality assurance.

## 📊 Current Test Status

| Component | Tests | Coverage | Status |
|-----------|-------|----------|--------|
| **Backend** (`@medichain/backend`) | 769 tests | 100% | ✅ Complete - All 65 test suites passing |
| **Shared Utils** (`@medichain/shared-utils`) | 84 tests | 100% | ✅ Complete - All 2 test suites passing |
| **API Client** (`@medichain/api-client`) | 135 tests | 100% | ✅ Complete - All 3 test suites passing |
| **Website** (`@medichain/website`) | 0 tests (initially) | 0% | 🔄 In Progress - Infrastructure created |
| **Admin Portal** (`@medichain/admin-portal`) | 0 tests | 0% | ⏳ Pending - To be configured |
| **Mobile** (`@medichain/mobile`) | Integration tests | Partial | ⏳ To Expand |

## 🎯 Phase 1: Website Test Coverage (Weeks 1-3)
**Objective**: Add comprehensive unit tests for website application

### Week 1: Jest Configuration & Setup ✅
- [x] **Complete**: Configure Jest for Next.js 16 website app
  - Created `website/jest.config.js` with ts-jest and babel configuration
  - Created `website/babel.config.js` with TypeScript and React presets
  - Configured module name mapping for `@medichain/` aliases
  - Created `__mocks__/fileMock.js` for image imports
  - Created `jest.setup.js` for global test setup
- [ ] **Auth tests** - Initial file created (`auth.spec.ts`)
- [ ] **Catalog tests** - Initial file created (`catalog.spec.ts`)
- [ ] **Cart tests** - Initial file created (`cart.spec.ts`)

### Week 2: Expand Website Test Coverage
- [ ] **Orders tests**: Order placement, order history, order detail
- [ ] **Returns tests**: Return initiation, return processing, refund flow
- [ ] **Search tests**: Product search functionality, filter results
- [ ] **Shipments tests**: Shipment tracking, delivery status
- [ ] **Support tests**: Support ticket interaction, status updates

### Week 3: Coverage Verification
- [ ] Achieve **80%+ test coverage** on critical website paths
- [ ] Generate coverage reports
- [ ] Fix any failing tests
- [ ] Document test configurations for future use

## 📦 Phase 2: Admin Portal Tests (Weeks 4-6)
**Objective**: Add unit tests for admin portal application

### Week 4: Jest Configuration
- [ ] **Configure Jest for admin Next.js 16 app**
  - Follow same pattern as website setup
  - Configure for Next.js 16 with custom tsconfig
  - Handle `jsx: "preserve"` configuration

### Week 5: Admin Portal Test Suites
- [ ] **User-role management tests**: Permission assignments, role validation
- [ ] **Order management tests**: Order status updates, order tracking
- [ ] **Inventory/stock update tests**: Stock level updates, product availability
- [ ] **Report generation tests**: Report creation, PDF generation, data exports
- [ ] **Payment processing tests**: Payment verification, transaction history

### Week 6: Coverage Verification
- [ ] Achieve **80%+ test coverage** on critical admin paths
- [ ] Verify all admin features have test coverage
- [ ] Run full test suite across all packages

## 📱 Phase 3: Mobile Integration Tests (Weeks 7-9)
**Objective**: Expand mobile test coverage

### Week 7: Jest Setup
- [ ] **Configure Jest for React Native/Expo environment**
  - Leverage existing test configuration if possible
  - Set up test devices/emulators configuration
- [ ] **Create test setup files and mocks**

### Week 8: Mobile Test Suites
- [ ] **Write integration tests for key flows**
  - Login, navigation, order placement
  - State management scenarios
- [ ] **Test Expo-specific features**
  - Push notifications (if configured)
  - Camera, QR code scanning

### Week 9: Coverage Verification
- [ ] Achieve reasonable test coverage on mobile critical paths
- [ ] Ensure integration tests run across supported devices
- [ ] Document mobile test configuration

## 📈 Phase 4: Comprehensive Review (Weeks 10-12)
**Objective**: Final test suite verification and quality assurance

### Week 10: Full Suite Execution
- [ ] Run **all test suites** across all packages
- [ ] Backend: 65 test suites, 769 tests - verify still passing
- **Shared utils**: 2 test suites, 84 tests - verify still passing
- **API client**: 3 test suites, 135 tests - verify still passing
- **Website**: New test suites - verify passing
- **Admin Portal**: New test suites - verify passing
- **Mobile**: Integration tests - verify passing

### Week 11: Coverage Analysis
- [ ] Generate comprehensive coverage report
- [ ] Identify any gaps in test coverage
- [ ] Prioritize remaining uncovered critical paths
- [ ] Set coverage minimums for CI/CD

### Week 12: Final Verification
- [ ] **All tests must pass** across entire platform
- [ ] Coverage report finalized
- [ ] Test documentation updated
- [ ] **Plan complete** - platform is test-covered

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
- [ ] Test data fixtures created where needed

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

## 🔧 Technical Notes

### Website Test Configuration
- The website uses Next.js 16 with a custom tsconfig extending `@medichain/config/tsconfig/nextjs.json`
- The tsconfig sets `jsx: "preserve"` which means TypeScript doesn't transform JSX
- Requires using babel for JSX transformation in Jest tests
- Configuration files already created: `website/jest.config.js`, `website/babel.config.js`
- **Important**: Regex literals in test files (e.g., `/sign in/i`) cause parsing errors with the current babel configuration. Use `RegExp` constructor (`new RegExp('sign in', 'i')`) or string matches (`screen.getByText('Sign In')`) instead.

### Test Framework
- **Jest** for all test suites
- **ts-jest** for TypeScript transformation
- **babel-jest** for JSX transformation (website)
- **jsdom** test environment (web apps)
- **react-native** test environment (mobile)

### No New Features
- All existing functionality remains unchanged
- Only test files and configurations added
- No behavioral changes to the application
- Focus on verification and validation

## 📅 Timeline Summary

| Phase | Weeks | Focus |
|-------|-------|-------|
| **Phase 1** | 1-3 | Website test coverage expansion |
| **Phase 2** | 4-6 | Admin Portal test configuration |
| **Phase 3** | 7-9 | Mobile integration tests expansion |
| **Phase 4** | 10-12 | Full suite verification & final report |

**Total Duration**: 12 weeks (3 months)

## ✅ Completed So Far

- **Phase 0**: Foundation established - all core test suites passing (769 backend, 84 shared utils, 135 API client)
- **Phase 1 (Partial)**: Website Jest infrastructure created
  - `website/jest.config.js` - Created
  - `website/babel.config.js` - Created
  - `website/__mocks__/fileMock.js` - Created
  - `website/jest.setup.js` - Created
  - `website/src/features/auth/auth.spec.ts` - Created
  - `website/src/features/catalog/catalog.spec.ts` - Created
  - `website/src/features/cart/cart.spec.ts` - Created
- **Phase 1 ( Ongoing)**: Test file expansion in progress

## 📋 Immediate Actions

1. **Resolve regex parsing issue** - Website tests block by babel configuration
2. **Expand auth.spec.ts** - Complete login/logout/logout test suite
3. **Expand catalog.spec.ts** - Add product browsing and filter tests
4. **Expand cart.spec.ts** - Add cart functionality and checkout tests
5. **Add orders.spec.ts** - Order placement and history tests
6. **Add returns.spec.ts** - Return initiation and processing tests
7. **Add search.spec.ts** - Product search functionality tests
8. **Add shipments.spec.ts** - Shipment tracking and delivery status tests
9. **Generate coverage report** - Document current coverage status
10. **Verify all tests pass** - Ensure no regressions in backend/shared utils/API client

The plan is now **purely test-driven** with no feature development. All effort goes into test creation, configuration, and coverage improvement across the existing GA_Edif_pharma platform.
# GA_Edif_pharma Recommendations

## Test Coverage - Current Status

### ✅ Already Complete (100% Passing)
- **Backend**: 769 tests across 65 suites - No changes needed
- **Shared Utils**: 84 tests across 2 suites - No changes needed
- **API Client**: 135 tests across 3 suites - No changes needed

### 🔄 In Progress - Website Tests
- **Status**: Jest configuration initiated, test files created
- **Challenge**: Next.js 16 with `jsx: "preserve"` tsconfig requires babel transformation
- **Files created**: 
  - `website/jest.config.js` - ts-jest with babel config
  - `website/babel.config.js` - TypeScript + React presets
  - `website/__mocks__/fileMock.js` - Image mock
  - `website/jest.setup.js` - Global setup
  - `website/src/features/auth/auth.spec.ts` - Auth test (created)
  - `website/src/features/catalog/catalog.spec.ts` - Catalog test (created)
  - `website/src/features/cart/cart.spec.ts` - Cart test (created)
- **Next steps**: Resolve regex parsing issues, expand test coverage to orders, returns, search, shipments, support

### ⏳ Pending - Admin Portal Tests
- **Status**: Not yet configured
- **Plan**: Follow same pattern as website setup
- **Estimated effort**: 1 week for Jest config + 1 week for test files

### 📋 Mobile Integration Tests
- **Status**: Available, to be expanded
- **Plan**: Leverage existing Jest config, add integration tests for key flows

## Development Priorities - Test-Driven Focus

### Phase 1: Website Test Coverage (Weeks 1-3)
- [ ] Resolve babel regex parsing issue (currently blocking test execution)
- [ ] Expand auth.spec.ts with complete login/logout/logout tests
- [ ] Expand catalog.spec.ts with product browsing and filter tests
- [ ] Expand cart.spec.ts with cart functionality and checkout tests
- [ ] Add orders.spec.ts for order placement and history
- [ ] Add returns.spec.ts for return initiation and processing
- [ ] Add search.spec.ts for product search functionality
- [ ] Add shipments.spec.ts for tracking and delivery status
- [ ] Achieve 80%+ coverage on critical website paths

### Phase 2: Admin Portal Tests (Weeks 4-6)
- [ ] Configure Jest for admin Next.js 16 app
- [ ] Add user-role management tests
- [ ] Add order management tests
- [ ] Add inventory/stock update tests
- [ ] Add report generation tests
- [ ] Add payment processing tests
- [ ] Achieve 80%+ coverage on critical admin paths

### Phase 3: Mobile Integration Tests (Weeks 7-9)
- [ ] Expand existing integration tests
- [ ] Add tests for key user flows (login, navigation, orders)
- [ ] Test Expo-specific features

### Phase 4: Comprehensive Verification (Weeks 10-12)
- [ ] Run all test suites across entire platform
- [ ] Generate final coverage report
- [ ] Verify no regressions in existing tests
- [ ] Document test configurations for future use

## Key Technical Notes

### Website Test Setup Challenges
- The website uses Next.js 16 with a custom tsconfig extending `@medichain/config/tsconfig/nextjs.json`
- The tsconfig sets `jsx: "preserve"` which means TypeScript doesn't transform JSX
- Requires using babel for JSX transformation in Jest tests
- Configuration files already created: `website/jest.config.js`, `website/babel.config.js`
- **Current blocker**: Regex literals in test files cause parsing errors - need to use `RegExp` constructor or string matches

### Test Infrastructure Status
- **Backend**: 769/769 tests passing - Complete, no further work needed
- **Shared utils**: 84/84 tests passing - Complete, no further work needed
- **API client**: 135/135 tests passing - Complete, no further work needed
- **Website**: Infrastructure initiated, test files created, configuration refining needed
- **Admin Portal**: Not configured - to be started in Phase 2
- **Mobile**: Integration tests available - to be expanded in Phase 3

## Test File Summary
- `website/src/features/auth/auth.spec.ts` - Auth tests (created, pending configuration resolution)
- `website/src/features/catalog/catalog.spec.ts` - Catalog tests (created)
- `website/src/features/cart/cart.spec.ts` - Cart tests (created)
- Backend: 65 test suites, 769 tests - Complete
- Shared utils: 2 test suites, 84 tests - Complete
- API client: 3 test suites, 135 tests - Complete

## Recommended Next Steps

1. **Immediate**: Resolve the regex/babel parsing issue blocking website test execution
2. **Short-term**: Expand website test coverage to all critical paths (orders, returns, search, shipments, support)
3. **Medium-term**: Configure Admin Portal Jest tests following website pattern
4. **Long-term**: Expand mobile integration tests
5. **Maintenance**: Keep test suites running in CI/CD pipeline

## Test Coverage Goals by Phase

| Phase | Focus | Target |
|-------|-------|--------|
| **Phase 1** | Website critical paths | 80%+ coverage |
| **Phase 2** | Admin Portal critical paths | 80%+ coverage |
| **Phase 3** | Mobile key user flows | 70%+ coverage |
| **Phase 3** | Full suite verification | All tests passing, no regressions |
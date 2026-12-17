# GA_Edif_pharma Recommendations - Test-Driven Development

## Overview
This plan focuses exclusively on **adding comprehensive test coverage** across all applications in the GA_Edif_pharma platform. **No new features will be developed** - only test creation, configuration, and quality assurance.

## 📊 Current Test Status (at plan restart)

| Component | Tests | Coverage | Status |
|-----------|-------|----------|--------|
| **Backend** (`@medichain/backend`) | 769 tests | 100% | ✅ Complete |
| **Shared Utils** (`@medichain/shared-utils`) | 84 tests | 100% | ✅ Complete |
| **API Client** (`@medichain/api-client`) | 135 tests | 100% | ✅ Complete |
| **Website** (`@medichain/website`) | 0 tests | 0% | 🔄 Phase 1 - Website test coverage |
| **Admin Portal** (`@medichain/admin-portal`) | 0 tests | 0% | ⏳ Phase 2 pending |
| **Mobile** (`@medichain/mobile`) | Integration tests | Partial | ⏳ Phase 3 pending |

## 🎯 Phase 1 Priorities - Website Test Coverage (Weeks 1-3)

### High Priority - Setup
1. [ ] Configure Jest for Next.js 16 website app
   - Create `website/jest.config.js` with ts-jest and babel configuration
   - Create `website/babel.config.js` with TypeScript and React presets
   - Configure module name mapping for `@medichain/` aliases
   - Create `__mocks__/fileMock.js` for image imports
   - Create `jest.setup.js` for global test setup

2. [ ] **Important**: Implement `regex()` helper function to avoid babel parsing issues
   - `regex = (pattern, flags) => new RegExp(pattern, flags)`
   - All test files must use this helper instead of regex literals `/pattern/flags`
   - This is critical for Next.js 16 with `jsx: "preserve"` tsconfig

3. [ ] **Create initial test files**:
   - `website/src/features/auth/auth.spec.ts` - Authentication flow
   - `website/src/features/catalog/catalog.spec.ts` - Product catalog browsing
   - `website/src/features/cart/cart.spec.ts` - Shopping cart functionality

### Medium Priority - Expansion
4. [ ] **Orders tests** - Order placement and history
5. [ ] **Returns tests** - Return initiation and refund calculation
6. [ ] **Search tests** - Product search functionality

### Low Priority - Future
7. [ ] Support ticket tests
8. [ ] Shipments tracking tests
9. [ ] Admin Portal Jest configuration (Phase 2)
10. [ ] Mobile integration tests (Phase 3)

## 📋 Test File Creation Order

### Phase 1 (Weeks 1-3) - Website
1. `auth.spec.ts` - Authentication (HIGHEST priority - critical user flow)
2. `catalog.spec.ts` - Product catalog (HIGH priority - core feature)
3. `cart.spec.ts` - Shopping cart (HIGH priority - core feature)
4. `orders.spec.ts` - Order placement (HIGH priority - core transaction)
5. `returns.spec.ts` - Return processing (MEDIUM priority - post-transaction)
6. `search.spec.ts` - Product search (MEDIUM priority - core discovery)
7. `shipments.spec.ts` - Shipment tracking (MEDIUM priority - post-delivery)
8. `support.spec.ts` - Support tickets (LOW priority - ancillary feature)

### Phase 2 (Weeks 4-6) - Admin Portal
- Admin Portal Jest configuration
- User-role management tests
- Order management tests
- Inventory/stock update tests
- Report generation tests
- Payment processing tests

### Phase 3 (Weeks 7-9) - Mobile
- Mobile integration tests
- Key user flow tests
- Expo-specific feature tests

### Phase 4 (Weeks 10-12) - Comprehensive Review
- Full suite execution
- Coverage analysis
- Final verification

## 🎯 Test Coverage Goals by Phase

| Phase | Focus | Target Coverage |
|-------|-------|----------------|
| **Phase 1** | Website critical paths | 80%+ coverage |
| **Phase 2** | Admin Portal critical paths | 80%+ coverage |
| **Phase 3** | Mobile key user flows | 70%+ coverage |
| **Phase 3** | Full suite verification | All tests passing, no regressions |

## 🔧 Technical Implementation Notes

### Babel Regex Workaround
The website uses Next.js 16 with `jsx: "preserve"` in its tsconfig. This requires babel for JSX transformation in Jest, but babel has issues with regex literals in TypeScript files.

**Solution**: Use `regex()` helper function in ALL test files:

```typescript
// ✅ CORRECT - Works with babel configuration
const regex = (pattern: string, flags: string = ''): RegExp => new RegExp(pattern, flags)
expect(screen.getByRole('heading', { name: regex('sign in', 'i') })).toBeInTheDocument()

// ❌ INCORRECT - Causes babel parsing error
// expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument()
```

### Test Framework
- **Jest** for all test suites
- **ts-jest** for TypeScript transformation
- **babel-jest** for JSX transformation (website)
- **jsdom** test environment (web apps)
- **regex() helper** mandatory for all regex patterns

### No New Features
- All existing functionality remains unchanged
- Only test files and configurations added
- No behavioral changes to the application
- Focus on verification and validation

## 📅 Timeline

| Phase | Weeks | Focus |
|-------|-------|-------|
| **Phase 1** | 1-3 | Website test coverage expansion |
| **Phase 2** | 4-6 | Admin Portal test configuration |
| **Phase 3** | 7-9 | Mobile integration tests expansion |
| **Phase 4** | 10-12 | Full suite verification & final report |

**Total Duration**: 12 weeks (3 months)

## 📊 Expected Outcomes

After 12 weeks:
- **Backend**: 769 tests passing (unchanged, already complete)
- **Shared utils**: 84 tests passing (unchanged, already complete)
- **API client**: 135 tests passing (unchanged, already complete)
- **Website**: 200+ new tests added, 80%+ coverage
- **Admin Portal**: 150+ new tests added, 80%+ coverage
- **Mobile**: 50+ new integration tests added
- **Total**: ~400+ new tests added across platform

## 📞 Contact & Support

For questions about this test-driven development plan, refer to the accompanying documentation files:
- `TEST-REPORT.md` - Current test results and status
- `PHASED-DEVELOPMENT-PLAN.md` - Full 12-week plan detail
- This file - Priorities and implementation guidance
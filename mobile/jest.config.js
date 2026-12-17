/**
 * Jest configuration for Mobile (React Native/Expo)
 * Uses jest-expo for React Native integration testing
 */

const customJestConfig = {
  // Collect coverage from mobile source files
  collectCoverageFrom: [
    'mobile/**/*.{ts,tsx}',
    '!mobile/**/*.d.ts',
    '!mobile/**/*.spec.ts',
    '!mobile/**/__tests__/**',
    '!mobile/**/__mocks__/**',
    '!mobile/node_modules/**',
  ],
  // Test environment set up for React Native
  testEnvironment: 'react-native',
  // Test file pattern - match .spec.ts and .test.ts files
  testRegex: '(/__tests__/.*|\\.(spec|test)\\.(ts|tsx|js))$',
  // Transform TypeScript files using jest-expo preset
  transform: {
    '^.+\\.(ts|tsx)$': [
      'metro-transform-jest',
      {
        // https://docs.expo.dev/guides/metro-config
        enableBabelMetadata: true,
      },
    ],
    // Transform JavaScript files
    '^.+\\.(js|jsx|mjs|cjs)$': [
      'babel-jest',
      {
        presets: ['@babel/preset-env', '@babel/preset-react'],
        plugins: [],
      },
    ],
  },
  // Ignore node_modules from transformation
  transformIgnorePatterns: [
    '/node_modules/',
  ],
  // Set up after environment (for native modules etc.)
  setupFilesAfterEnv: ['mobile/jest.setup.js'],
  // Coverage directory
  coverageDirectory: 'coverage',
  // Coverage reporters
  coverageReporters: ['text', 'lcov', 'json'],
  // Verbose output
  verbose: true,
  // Module name mapping for aliases
  moduleNameMapper: {
    // Handle module paths starting with @monorepo/
    '^@medichain/(.*)$': 'mobile/src/$1',
    // Handle CSS modules
    '^.+\\.(css|scss|sass)$': 'identity-obj-proxy',
    // Handle image imports
    '^.+\\.(png|jpg|svg|jpeg|gif|webp)$': 'mobile/__mocks__/fileMock.js',
    // Handle relative imports
    '^mobile/src/(.*)$': 'mobile/src/$1',
  },
  // Roots to search for test files
  roots: ['mobile/src', 'mobile/test'],
}

module.exports = customJestConfig
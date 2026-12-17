/**
 * Jest configuration for Admin Portal
 * Uses ts-jest for TypeScript and Jest environment for DOM testing
 */

const customJestConfig = {
  // Collect coverage from src directory
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/pages/_document.tsx',
    '!src/pages/_app.tsx',
    '!src/styles/**',
    '!**/node_modules/**',
  ],
  // Test environment set up for DOM testing (React components)
  testEnvironment: 'jsdom',
  // Test file pattern - match .spec.ts and .spec.tsx files
  testRegex: '\\.spec\\.tsx?$',
  // Transform TypeScript files using ts-jest
  transform: {
    '^.+\\.(ts|tsx)$': [
      'ts-jest',
      {
        tsconfig: 'tsconfig.json',
        isolatedModules: true,
        diagnostics: false,
      },
    ],
    // Transform JS/JSX files with babel for full JSX support
    '^.+\\.(js|jsx|mjs|cjs)$': [
      'babel-jest',
      {
        presets: [
          ['@babel/preset-react', { runtime: 'automatic' }],
          '@babel/preset-typescript',
        ],
        plugins: [],
      },
    ],
    // Transform plain JS files
    '^.+\\.js$': ['babel-jest'],
  ],
  // Ignore node_modules from transformation (they're already built)
  transformIgnorePatterns: [
    '/node_modules/',
  ],
  // Set up after environment (for DOM APIs etc.)
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // Coverage directory
  coverageDirectory: 'coverage',
  // Coverage reporters
  coverageReporters: ['text', 'lcov', 'json'],
  // Verbose output
  verbose: true,
  // Module name mapping for aliases
  moduleNameMapper: {
    // Handle module paths starting with @medichain/
    '^@medichain/(.*)$': '<rootDir>/src/$1',
    // Handle CSS modules
    '^.+\\.(css|scss|sass)$': 'identity-obj-proxy',
    // Handle image imports
    '^.+\\.(png|jpg|svg|jpeg|gif|webp)$': '<rootDir>/__mocks__/fileMock.js',
    // Handle relative imports within src
    '^src/(.*)$': '<rootDir>/src/$1',
  },
  // Roots to search for test files
  roots: ['<rootDir>/src', '<rootDir>/test'],
}

module.exports = customJestConfig
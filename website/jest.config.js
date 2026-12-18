/**
 * Jest configuration for MediChain Website
 * Uses ts-jest for TypeScript with proper JSX configuration
 * Configuration points to this directory's tsconfig.json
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
  // Configure JSX transformation - use this directory's tsconfig
  transform: {
    '^.+\\.(ts|tsx)$': [
      'ts-jest',
      {
        tsconfig: 'tsconfig.json',
        isolatedModules: true,
        // Use babel for JSX transformation since tsconfig has jsx: preserve
        babel: {
          configFile: './babel.config.js',
        },
        // Disable TypeScript diagnostics for JSX since babel handles it
        diagnostics: false,
      },
    ],
    // Transform plain JS/JSX files with babel
    '^.+\\.(js|jsx)$': [
      'babel-jest',
      {
        presets: [
          '@babel/preset-typescript',
          ['@babel/preset-react', { runtime: 'automatic' }],
        ],
        plugins: [],
      },
    ],
  },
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
    // Handle relative imports within src directory only
    '^src/(.*)$': '<rootDir>/src/$1',
  },
  // Roots to search for test files
  roots: ['<rootDir>/src', '<rootDir>/test'],
}

module.exports = customJestConfig
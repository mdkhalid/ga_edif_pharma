// Jest setup for admin portal tests
// Global mocks and setup can go here

// Mock Next.js navigator
Object.defineProperty(window, 'navigator', {
  value: {
    userAgent: 'node.js',
    platform: 'linux x86_64',
    product: 'undefined',
    msSaveOrOpenBlob: function() {},
    sendBeacon: function() {},
  },
  writable: true,
})
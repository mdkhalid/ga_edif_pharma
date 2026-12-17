// Jest setup for mobile tests
// Global mocks and setup can go here

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () => {
  const storage = {};
  return {
    getItem: jest.fn((key) => storage[key] || null),
    setItem: jest.fn((key, value) => {
      storage[key] = value;
      return Promise.resolve(value);
    }),
    removeItem: jest.fn((key) => {
      delete storage[key];
      return Promise.resolve();
    }),
    multiGet: jest.fn((keys) => Promise.all(keys.map(key => storage[key] || null))),
    multiSet: jest.fn((entries) => Promise.all(
      entries.map(([key, value]) => storage[key] = value)
    )),
    multiRemove: jest.fn((keys) => Promise.all(
      keys.map(key => delete storage[key])
    )),
  };
});

// Mock NetInfo
jest.mock('@react-native-community/netinfo', () => {
  const NetInfo = require('react-native-community/netinfo');
  const originalNetInfo = require('react-native-community/netinfo');
  return {
    ...originalNetInfo,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  };
});

// Mock expo modules
jest.mock('expo', () => {
  const Expo = require('expo');
  const originalExpo = require('expo');
  return {
    ...originalExpo,
    SMS: {
      shareAsync: jest.fn(),
    },
    Contacts: {
      requestPermissionsAsync: jest.fn(),
      getPermissionsAsync: jest.fn(),
      saveContactAsync: jest.fn(),
    },
    Location: {
      getCurrentPositionAsync: jest.fn(),
      requestPermissionsAsync: jest.fn(),
    },
    Notifications: {
      requestPermissionsAsync: jest.fn(),
    },
  };
});
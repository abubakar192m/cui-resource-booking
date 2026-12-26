// The suites share one test database, so run them one file at a time (--runInBand in the script).
export default {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  globalSetup: '<rootDir>/tests/setup.js',
  transform: {},
  testTimeout: 20_000,
};

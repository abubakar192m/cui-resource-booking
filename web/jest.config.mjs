import nextJest from 'next/jest.js';

const createJestConfig = nextJest({ dir: './' });

/** @type {import('jest').Config} */
const config = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // Playwright owns e2e/.
  testPathIgnorePatterns: ['<rootDir>/node_modules/', '<rootDir>/.next/', '<rootDir>/e2e/'],
  moduleNameMapper: {
    // next-auth ships ES modules that Jest does not transform: tests use a stub instead.
    '^@/auth$': '<rootDir>/test/auth-mock.ts',
    '^next-auth/react$': '<rootDir>/test/next-auth-react-mock.ts',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};

export default createJestConfig(config);

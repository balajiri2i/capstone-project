/** @type {import('jest').Config} */
module.exports = {
  testTimeout: 30000,
  maxWorkers: 1,
  globalSetup: '<rootDir>/jest.global-setup.js',
  setupFiles: ['<rootDir>/jest.env.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: { jsx: 'preserve', module: 'commonjs', isolatedModules: true, esModuleInterop: true },
        diagnostics: false,
      },
    ],
  },
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/__tests__/unit/**/*.test.ts',
    '<rootDir>/__tests__/integration/**/*.test.ts',
  ],
  collectCoverageFrom: [
    'lib/**/*.ts',
    'app/api/**/*.ts',
    '!**/*.d.ts',
    '!lib/prisma.ts',
    '!lib/api-client.ts',
    '!lib/cn.ts',
  ],
  coverageThreshold: {
    global: {
      statements: 90,
      branches: 80,
      functions: 90,
      lines: 90,
    },
  },
  clearMocks: true,
}

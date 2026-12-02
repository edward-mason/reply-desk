import nextJest from 'next/jest.js';

const createJestConfig = nextJest({ dir: './' });

export default createJestConfig({
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  // Tests always run against the invented fixture corpus, never against whatever was last ingested.
  moduleNameMapper: { '^.+/data/corpus\\.json$': '<rootDir>/data/fixtures/corpus.sample.json' },
});

if (!process.env.TEST_DATABASE_URL) {
  throw new Error(
    "Set TEST_DATABASE_URL to a disposable PostgreSQL database. Use npm run test:unit or npm run test:browser when PostgreSQL is unavailable.",
  );
}

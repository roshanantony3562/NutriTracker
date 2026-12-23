-- Email verification and password-reset emails were removed (the app is back to plain email + password).
-- User.sessionVersion stays: changing the password in Settings still signs out other devices.
DROP TABLE "EmailToken";
ALTER TABLE "User" DROP COLUMN "emailVerifiedAt";

export enum UserRole {
  ADMIN = 'ADMIN',
  ORGANIZER = 'ORGANIZER',
  // Retained so existing STAFF accounts and frontend sessions continue to work.
  STAFF = 'STAFF',
  STUDENT = 'STUDENT',
}

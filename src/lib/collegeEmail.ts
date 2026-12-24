export const COLLEGE_EMAIL_DOMAIN = "sritcbe.ac.in";

export function isCollegeEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(`@${COLLEGE_EMAIL_DOMAIN}`);
}
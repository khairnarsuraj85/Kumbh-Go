export function normalizePhone(phone: string) {
  return phone.replace(/[^\d+]/g, '').replace(/^0+/, '');
}

export function validateLogin(phone: string, password: string) {
  const errors: Record<string, string> = {};
  if (normalizePhone(phone).length < 10) errors.phone = 'Enter a valid phone number.';
  if (password.length < 8) errors.password = 'Password must contain at least 8 characters.';
  return errors;
}

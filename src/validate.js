// Each function returns { value } when the input is good, or { error } when it is not.

function text(input, field, max) {
  if (typeof input !== 'string') return { error: `${field} must be text` };
  const value = input.trim();
  if (!value) return { error: `${field} is required` };
  if (value.length > max) return { error: `${field} must be ${max} characters or fewer` };
  return { value };
}

function date(input) {
  if (input === undefined || input === null || input === '') return { value: null };
  const error = { error: 'Due date must be a real date in YYYY-MM-DD format' };
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return error;
  // Rejects impossible dates such as 2026-02-30.
  const parsed = new Date(`${input}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input) return error;
  return { value: input };
}

// Database ids are positive whole numbers that fit in a Postgres INTEGER.
function id(input) {
  return Number.isInteger(input) && input > 0 && input <= 2147483647;
}

function email(input) {
  if (typeof input !== 'string') return { error: 'Email is required' };
  const value = input.trim().toLowerCase();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { error: 'Enter a valid email address' };
  }
  return { value };
}

// bcrypt only reads the first 72 bytes, so longer passwords are refused.
function password(input) {
  if (typeof input !== 'string' || input.length < 8) return { error: 'Password must be at least 8 characters' };
  if (Buffer.byteLength(input) > 72) return { error: 'Password is too long' };
  return { value: input };
}

module.exports = { text, date, id, email, password };

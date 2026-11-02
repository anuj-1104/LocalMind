/** Form validation rules (Android parity + production quality). */

export interface FieldErrors {
  [field: string]: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isEmail = (v: string): boolean => EMAIL_RE.test(v.trim());
export const isRequired = (v: string): boolean => v.trim().length > 0;
export const isNumeric = (v: string): boolean => /^\d+(\.\d+)?$/.test(v.trim());

/** Login: email + password required. */
export function validateLogin(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!isRequired(email)) errors.email = 'Email address is required.';
  else if (!isEmail(email)) errors.email = 'Enter a valid email address.';
  if (!isRequired(password)) errors.password = 'Password is required.';
  return errors;
}

/** Register: name + email + password required. */
export function validateRegister(
  name: string,
  email: string,
  password: string,
): FieldErrors {
  const errors: FieldErrors = {};
  if (!isRequired(name)) errors.name = 'Full name is required.';
  if (!isRequired(email)) errors.email = 'Email address is required.';
  else if (!isEmail(email)) errors.email = 'Enter a valid email address.';
  if (!isRequired(password)) errors.password = 'Password is required.';
  else if (password.length < 6) errors.password = 'Password must be at least 6 characters.';
  return errors;
}

/** Workspace: name required. */
export function validateWorkspace(name: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!isRequired(name)) errors.name = 'Workspace name is required.';
  return errors;
}

/** Task: title required, priority within allowed set, due date optional. */
export function validateTask(
  title: string,
  priority: string,
  dueDate: string,
): FieldErrors {
  const errors: FieldErrors = {};
  if (!isRequired(title)) errors.title = 'Task title is required.';
  const priorities = ['high', 'medium', 'low'];
  if (priority && !priorities.includes(priority.toLowerCase())) {
    errors.priority = 'Priority must be high, medium or low.';
  }
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) {
    errors.dueDate = 'Due date must be YYYY-MM-DD.';
  }
  return errors;
}

/** Server URL: must be a valid http(s) URL. */
export function validateServerUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!isRequired(trimmed)) return 'Server URL cannot be empty.';
  if (!/^https?:\/\/[a-zA-Z0-9_.-]+(:\d+)?(\/.*)?$/i.test(trimmed)) {
    return 'Enter a valid URL starting with http:// or https://';
  }
  return null;
}

/** Compiled emptiness helper for a required text input. */
export function firstError(errors: FieldErrors): string | null {
  const keys = Object.keys(errors);
  return keys.length ? errors[keys[0]] : null;
}

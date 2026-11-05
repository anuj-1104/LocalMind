import {
  validateLogin,
  validateRegister,
  validateTask,
  validateServerUrl,
} from '../src/utils/validators';

describe('Validators', () => {
  describe('validateLogin', () => {
    it('requires email and password', () => {
      const errors = validateLogin('', '');
      expect(errors.email).toBeDefined();
      expect(errors.password).toBeDefined();
    });

    it('rejects invalid email formats', () => {
      const errors = validateLogin('invalid-email', '123456');
      expect(errors.email).toBe('Enter a valid email address.');
    });

    it('passes valid login input', () => {
      const errors = validateLogin('user@example.com', 'password123');
      expect(Object.keys(errors).length).toBe(0);
    });
  });

  describe('validateRegister', () => {
    it('requires name, valid email, and password of length >= 6', () => {
      const errors = validateRegister('', 'invalid', '123');
      expect(errors.name).toBeDefined();
      expect(errors.email).toBeDefined();
      expect(errors.password).toBe('Password must be at least 6 characters.');
    });

    it('passes valid registration', () => {
      const errors = validateRegister('Jane Doe', 'jane@example.com', 'secret123');
      expect(Object.keys(errors).length).toBe(0);
    });
  });

  describe('validateServerUrl', () => {
    it('rejects empty URL', () => {
      expect(validateServerUrl('')).toBe('Server URL cannot be empty.');
    });

    it('accepts localhost with port', () => {
      expect(validateServerUrl('http://localhost:8000/')).toBeNull();
    });

    it('accepts android emulator IP', () => {
      expect(validateServerUrl('http://10.0.2.2:8000')).toBeNull();
    });

    it('accepts local network IP', () => {
      expect(validateServerUrl('http://192.168.1.100:8000/')).toBeNull();
    });

    it('accepts https domain', () => {
      expect(validateServerUrl('https://api.localmind.ai/')).toBeNull();
    });
  });

  describe('validateTask', () => {
    it('requires task title', () => {
      const errors = validateTask('', 'high', '2026-09-15');
      expect(errors.title).toBe('Task title is required.');
    });

    it('validates priority and date format', () => {
      const errors = validateTask('Complete Conversion', 'invalid_priority', '15-09-2026');
      expect(errors.priority).toBeDefined();
      expect(errors.dueDate).toBe('Due date must be YYYY-MM-DD.');
    });
  });
});

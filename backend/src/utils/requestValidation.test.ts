import assert from 'node:assert/strict';
import test from 'node:test';
import { findInvalidObjectIdReferences } from './requestValidation';

test('accepts MongoDB IDs in relationship fields', () => {
  assert.deepEqual(findInvalidObjectIdReferences({
    employeeId: '0123456789abcdef01234567',
    leaveTypeId: 'abcdef0123456789abcdef01',
  }), []);
});

test('rejects labels and malformed IDs in nested relationship fields', () => {
  assert.deepEqual(findInvalidObjectIdReferences({
    entries: [{ shiftId: 'Morning Shift' }],
  }), ['entries[0].shiftId']);
});

test('accepts empty optional ID fields and validates ID arrays', () => {
  assert.deepEqual(findInvalidObjectIdReferences({
    reportingManagerId: '',
    employeeIds: ['0123456789abcdef01234567'],
  }), []);
  assert.deepEqual(findInvalidObjectIdReferences({
    employeeIds: ['not-an-id'],
  }), ['employeeIds']);
});

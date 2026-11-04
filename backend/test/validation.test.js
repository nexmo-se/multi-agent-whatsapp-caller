import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCustomerNumber, validateAgentName } from '../src/validation.js';

test('customer numbers require digits only and an international-looking length', () => {
  assert.equal(validateCustomerNumber('6591234567').valid, true);
  assert.equal(validateCustomerNumber('+6591234567').valid, false);
  assert.equal(validateCustomerNumber('659abc123').valid, false);
  assert.equal(validateCustomerNumber('123').valid, false);
});

test('agent names use safe URL username characters', () => {
  assert.equal(validateAgentName('testagent2'), true);
  assert.equal(validateAgentName('agent name'), false);
  assert.equal(validateAgentName('../admin'), false);
});

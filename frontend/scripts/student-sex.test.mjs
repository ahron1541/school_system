import test from 'node:test';
import assert from 'node:assert/strict';
import { personalFields, emptyProfile, sexOptions, sexSelection } from '../src/features/students/profile.js';
import { registrationFields } from '../src/features/students/registration.js';

test('Sex uses the compatible profile key in forms and review', () => {
  assert.equal(personalFields.find(([key]) => key === 'gender')[1], 'Sex');
  assert.equal(registrationFields({ profile: emptyProfile() }).find(([key]) => key === 'profile.gender')[1], 'Sex');
  assert.equal(emptyProfile().gender, '');
  assert.deepEqual(sexOptions, ['Male', 'Female']);
});

test('existing data displays without guessing or losing values', () => {
  assert.equal(sexSelection('male'), 'Male');
  assert.equal(sexSelection(' FEMALE '), 'Female');
  assert.equal(sexSelection(''), '');
  assert.equal(sexSelection('Not specified'), 'Not specified');
});

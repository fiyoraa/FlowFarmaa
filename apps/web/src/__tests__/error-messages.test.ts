import { describe, expect, it } from 'vitest';
import { ApiError, getFriendlyErrorMessage, mapApiErrorCodeToMessage } from '../api/error-messages';

describe('API Error Message Mapper', () => {
  it('maps known backend domain error codes to friendly actionable copy without leaking raw codes', () => {
    const knownCodes = [
      'INVALID_CREDENTIALS',
      'INSUFFICIENT_STOCK',
      'ALLERGY_CONFLICT',
      'INTERACTION_BLOCKED',
      'CONTROLLED_DRUG_APPROVAL_REQUIRED',
      'SAME_APPROVER_NOT_ALLOWED',
      'SLOT_FULL',
      'CANCEL_CUTOFF_PASSED',
      'COLD_CHAIN_STORAGE_REQUIRED',
      'BATCH_ALREADY_RESOLVED',
    ];

    for (const code of knownCodes) {
      const msg = mapApiErrorCodeToMessage(code);
      expect(msg.length).toBeGreaterThan(15);
      expect(msg).not.toMatch(/\b[A-Z]{2,}_[A-Z0-9_]+\b/);
    }
  });

  it('never leaks raw SCREAMING_SNAKE_CASE tokens when server sends an unknown code', () => {
    const err = new ApiError({
      status: 409,
      code: 'WEIRD_INTERNAL_XYZ_CODE',
      rawMessage: 'Failure caused by WEIRD_INTERNAL_XYZ_CODE on table foo',
    });

    const msg = getFriendlyErrorMessage(err);
    expect(msg).not.toContain('WEIRD_INTERNAL_XYZ_CODE');
  });
});

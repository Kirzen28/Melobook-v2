import assert from 'node:assert/strict';
import {
  buildTelHref,
  buildWhatsAppHref,
  extractPhoneDigits,
  sanitizePhoneInput,
  validatePhoneInput
} from './memberPhoneUtils';

// Valid empty phone
assert.equal(validatePhoneInput(''), null);
assert.equal(buildTelHref(''), null);
assert.equal(buildWhatsAppHref(''), null);

// French national mobile -> wa.me gets 33 prefix
assert.equal(validatePhoneInput('06 12 34 56 78'), null);
assert.equal(buildTelHref('06 12 34 56 78'), 'tel:0612345678');
assert.equal(buildWhatsAppHref('06 12 34 56 78'), 'https://wa.me/33612345678');

// International E.164 formats
assert.equal(validatePhoneInput('+33 6 12 34 56 78'), null);
assert.equal(buildTelHref('+33 6 12 34 56 78'), 'tel:+33612345678');
assert.equal(buildWhatsAppHref('+33 6 12 34 56 78'), 'https://wa.me/33612345678');
assert.equal(buildWhatsAppHref('0033612345678'), 'https://wa.me/33612345678');
assert.equal(buildWhatsAppHref('+1 (514) 555-0199'), 'https://wa.me/15145550199');

// Invalid inputs rejected safely
assert.ok(validatePhoneInput('12345'));
assert.ok(validatePhoneInput('06abc12345'));
assert.equal(buildTelHref('javascript:alert(1)'), null);
assert.equal(buildWhatsAppHref('javascript:alert(1)'), null);

// Length clamping & digit extraction
assert.equal(sanitizePhoneInput('  +33   6 12 34 56 78  '), '+33 6 12 34 56 78');
assert.equal(extractPhoneDigits('+33 (6) 12-34.56.78'), '33612345678');

// Optional pre-filled message encoding
assert.equal(buildWhatsAppHref('06 12 34 56 78', '   '), 'https://wa.me/33612345678');
assert.equal(
  buildWhatsAppHref('06 12 34 56 78', 'Salut Marie, dispos été ?'),
  `https://wa.me/33612345678?text=${encodeURIComponent('Salut Marie, dispos été ?')}`
);
assert.equal(buildWhatsAppHref('invalid', 'Salut'), null);

console.log('memberPhoneUtils tests passed');

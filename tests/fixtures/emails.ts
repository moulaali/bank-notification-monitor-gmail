import { EmailInput } from '../../src/lib/parser/ChaseEmailParser';

export const TRUSTED_SENDERS = ['no.reply.alerts@chase.com', '@chase.com'];

// Dec 1, 2026 14:41 local-ish epoch (ms). Value is illustrative.
const DEC_1_2026 = new Date(2026, 11, 1, 14, 41).getTime();

export const purchaseHtml: EmailInput = {
  from: 'Chase <no.reply.alerts@chase.com>',
  subject: 'You made a $71.65 transaction with Amazon.com',
  isHtml: true,
  internalDateMs: DEC_1_2026,
  body: `
    <html><body>
      <h1>You made a transaction</h1>
      <table>
        <tr><td>Account</td><td>Chase Freedom Unlimited (...2652)</td></tr>
        <tr><td>Made&nbsp;on</td><td>Dec 1, 2026 at 2:41 PM ET</td></tr>
        <tr><td>Merchant</td><td>Amazon.com</td></tr>
        <tr><td>Amount</td><td>$71.65</td></tr>
      </table>
      <p>If you don't recognize this, call us.</p>
    </body></html>`,
};

export const purchasePlain: EmailInput = {
  from: '"Chase Alerts" <no.reply.alerts@chase.com>',
  subject: 'Transaction alert',
  isHtml: false,
  internalDateMs: DEC_1_2026,
  body: [
    'Account: Chase Sapphire ending in 2652',
    'Date: 12/01/2026',
    'Merchant: Starbucks',
    'Amount: $6.45',
  ].join('\n'),
};

export const refundHtml: EmailInput = {
  from: 'Chase <no.reply.alerts@chase.com>',
  subject: 'You received a refund of $20.00',
  isHtml: true,
  internalDateMs: DEC_1_2026,
  body: `
    <div>
      <p>A refund was credited to your account.</p>
      <table>
        <tr><td>Account</td><td>Chase Freedom (...2652)</td></tr>
        <tr><td>Date</td><td>Dec 1, 2026</td></tr>
        <tr><td>Merchant</td><td>Amazon.com</td></tr>
        <tr><td>Amount</td><td>$20.00</td></tr>
      </table>
    </div>`,
};

export const paymentHtml: EmailInput = {
  from: 'Chase <no.reply.alerts@chase.com>',
  subject: 'Thank you for your payment',
  isHtml: true,
  internalDateMs: DEC_1_2026,
  body: `
    <div>
      <p>Thank you for your payment to your credit card account.</p>
      <table>
        <tr><td>Account</td><td>Chase Freedom (...2652)</td></tr>
        <tr><td>Date</td><td>Dec 1, 2026</td></tr>
        <tr><td>Amount</td><td>$500.00</td></tr>
      </table>
    </div>`,
};

export const untrustedSender: EmailInput = {
  from: 'Phisher <alerts@chasee-bank.ru>',
  subject: 'You made a $999.00 transaction with Totally Legit',
  isHtml: false,
  internalDateMs: DEC_1_2026,
  body: 'Merchant: Totally Legit\nAmount: $999.00',
};

export const malformed: EmailInput = {
  from: 'Chase <no.reply.alerts@chase.com>',
  subject: 'Your statement is ready',
  isHtml: true,
  internalDateMs: DEC_1_2026,
  body: '<p>Your December statement is now available. Log in to view it.</p>',
};

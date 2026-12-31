import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function loadLib(name) {
  const filename = fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const cjs = { exports: {} };
  const requireLib = (specifier) => loadLib(specifier.replace(/^@\/lib\//, ''));
  new Function('exports', 'require', 'module', outputText)(cjs.exports, requireLib, cjs);
  return cjs.exports;
}

const launch = loadLib('customer-launch');
const development = loadLib('customer-in-development');

test('referral copy promises cash only when a reward is configured', () => {
  const none = launch.referralRewardCopy({
    referralRewardEnabled: false,
    automaticCashReferralPayouts: false,
    referralRewardAmount: null,
  });
  assert.equal(none.title, 'Refer a Friend');
  assert.equal(none.canEarnCash, false);
  assert.doesNotMatch(none.headline, /\$100/);
  assert.doesNotMatch(none.headline, /configured|cash reward is offered/i);

  const configured = launch.referralRewardCopy({
    referralRewardEnabled: true,
    automaticCashReferralPayouts: true,
    referralRewardAmount: 40,
  });
  assert.equal(configured.canEarnCash, true);
  assert.match(configured.headline, /\$40\.00/);
  assert.doesNotMatch(configured.headline, /configured/i);
});

test('withdraw stays hidden unless the API allows it or a withdrawable balance is returned', () => {
  assert.equal(launch.canRequestWithdrawal({ launch: null, walletBalance: 75 }), true);
  assert.equal(launch.canRequestWithdrawal({
    launch: { cashWithdrawalsEnabled: false },
    walletBalance: 0,
    netAvailable: 0,
  }), false);
  assert.equal(launch.canRequestWithdrawal({
    launch: { cashWithdrawalsEnabled: true },
    walletBalance: 0,
  }), true);
  assert.equal(launch.canRequestWithdrawal({
    launch: { cashWithdrawalsEnabled: false },
    walletBalance: 75,
    netAvailable: 75,
  }), true);
  assert.equal(launch.canRequestWithdrawal({
    launch: { cashWithdrawalsEnabled: false, withdrawableBalance: 75 },
    walletBalance: 75,
  }), true);
});

test('ready launch sections drop the in-development notice', () => {
  assert.equal(development.inDevelopmentFor('/customer/membership').name, 'Membership');
  assert.equal(
    development.inDevelopmentFor('/customer/membership', ['/customer/membership', '/customer/refer']),
    null,
  );
  assert.equal(
    development.inDevelopmentFor('/customer/aftermarket', ['/customer/membership']).name,
    'Aftermarket',
  );
  assert.equal(development.shownInApp('/customer/support', ['/customer/support']), true);
});

test('blank counter copy is treated as no published offer', () => {
  assert.equal(launch.configuredOffer('', ''), null);
  assert.deepEqual(launch.configuredOffer('Show card', ''), { text: 'Show card', terms: '' });
});

test('legacy membership QR pages stay available until the verify API exists', () => {
  const page = fs.readFileSync(fileURLToPath(new URL('../src/app/member/[memberId]/page.tsx', import.meta.url)), 'utf8');
  assert.match(page, /result\.status === "unavailable"/);
  assert.match(page, /LegacyBenefitPage/);
  assert.match(page, /Customer Service Benefit/);
});

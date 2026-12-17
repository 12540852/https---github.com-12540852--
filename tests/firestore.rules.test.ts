import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

/**
 * Requires Firebase Firestore Emulator running (e.g. `firebase emulators:exec --only firestore "npm run test:rules"`).
 */
describe('Firestore Security Rules (N5)', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: 'wealthnote-rules-test',
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv?.cleanup();
  });

  it('denies reading or writing another user uid data', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/alice/accounts/acc1'), { name: 'Alice Bank' });
    });

    const bobDb = testEnv.authenticatedContext('bob').firestore();
    await assertFails(getDoc(doc(bobDb, 'users/alice/accounts/acc1')));
    await assertFails(setDoc(doc(bobDb, 'users/alice/accounts/acc2'), { name: 'Hacked' }));
  });

  it('denies unauthenticated reads on marketPrices and fxRates', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'marketPrices/0050'), { close: 195 });
      await setDoc(doc(ctx.firestore(), 'fxRates/USD_TWD'), { rate: 32.1 });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, 'marketPrices/0050')));
    await assertFails(getDoc(doc(anonDb, 'fxRates/USD_TWD')));

    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    await assertSucceeds(getDoc(doc(aliceDb, 'marketPrices/0050')));
    await assertFails(setDoc(doc(aliceDb, 'marketPrices/0050'), { close: 999 }));
  });

  it('rejects negative or decimal amounts on expense transactions', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();

    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/transactions/txNeg'), {
        type: 'expense',
        amount: -100,
        accountId: 'acc1',
        date: Timestamp.now(),
      })
    );

    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/transactions/txFloat'), {
        type: 'expense',
        amount: 120.5,
        accountId: 'acc1',
        date: Timestamp.now(),
      })
    );

    await assertSucceeds(
      setDoc(doc(aliceDb, 'users/alice/transactions/txOk'), {
        type: 'expense',
        amount: 120,
        accountId: 'acc1',
        date: Timestamp.now(),
      })
    );
  });

  it('rejects writes to non-whitelisted subcollections', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(aliceDb, 'users/alice/secretLogs/log1'), { data: 123 }));
    await assertSucceeds(setDoc(doc(aliceDb, 'users/alice/accounts/acc1'), { name: 'Bank' }));
  });
});

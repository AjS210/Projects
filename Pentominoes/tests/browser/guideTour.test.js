import test from 'node:test';
import assert from 'node:assert/strict';
import { openPhone } from './site.js';

test('guide tours navigate safely and explain review screens without a photo', async (t) => {
  const page = await openPhone(t);
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Quick guide').click();
  const guide = page.getByRole('dialog', { name: 'A quick guide to PentoLog' });
  await guide.waitFor();
  assert.equal(await button('View lid solution').count(), 1);
  assert.match(await guide.innerText(), /Your collection is local/);
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  for (const [name, first, steps] of [
    ['Play the 6 × 10 board', 'Choose a frame', 5],
    ['Capture your board', 'Find Collection Upload', 4],
    ['Check the grid', 'Open a photo', 4],
    ['Keep only the originals', 'Choose a collection frame', 4],
  ]) {
    await button(name).click();
    const tour = page.getByRole('dialog', { name: first });
    await tour.waitFor();
    assert.equal(await page.locator('.tour-spotlight').count(), 1);
    assert.equal(await page.locator('#main').evaluate((el) => el.inert), true);
    assert.ok(await button('Back').isDisabled());
    await button('Next').click();
    await button('Back').click();
    assert.equal(await tour.count(), 1);
    for (let i = 1; i < steps; i++) {
      await button('Next').click();
      assert.equal(await page.locator('.tour-spotlight').count(), 1);
    }
    if (name === 'Capture your board' || name === 'Check the grid')
      assert.equal(await page.getByLabel('Illustration of a later screen, not an active control').count(), 1);
    await button('All guides').click();
    await guide.waitFor();
  }
  await button('Capture your board').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.tour-card').count(), 0);
  assert.equal(await page.locator('#main').evaluate((el) => el.inert), false);
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before);
  await button('Quick guide').click();
  await button('Play the 6 × 10 board').click();
  for (let i = 0; i < 4; i++) await button('Next').click();
  await button('Done').click();
  assert.equal(await page.locator('.tour-card').count(), 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { openPhone } from './site.js';

const captureName = 'Capture your board & check the grid';
test('combined guide has seven visual steps and leaves user data untouched', async (t) => {
  const page = await openPhone(t);
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Quick guide').click();
  const guide = page.getByRole('dialog', { name: 'A quick guide to PentoLog' });
  await guide.waitFor();
  assert.equal(await button('View lid solution').count(), 1);
  assert.match(await guide.innerText(), /Your collection is local/);
  assert.equal(await button('Check the grid').count(), 0);
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await button(captureName).click();
  assert.equal(await page.locator('#main').evaluate((el) => el.inert), true);
  assert.ok(await button('Back').isDisabled());
  const titles = ['Find Collection Upload', 'Choose an image', 'Frame the whole board', 'Review before saving', 'Adjust the frame', 'Read the grid again', 'Correct and save'];
  for (let i = 0; i < titles.length; i++) {
    const tour = page.getByRole('dialog', { name: titles[i] });
    await tour.waitFor();
    assert.match(await tour.locator('.tour-kicker').innerText(), new RegExp(`${i + 1} / 7`));
    if (i < 2) assert.equal(await page.locator('.tour-spotlight').count(), 1);
    else {
      assert.equal(await page.locator('.tour-example-board').count(), 1);
      assert.match(await page.locator('.tour-preview').getAttribute('aria-label'), /not an active control/);
      assert.equal(await page.locator('.tour-spotlight').count(), 0);
    }
    if (i < 6) await button('Next').click();
  }
  await button('Back').click();
  await page.getByRole('dialog', { name: 'Read the grid again' }).waitFor();
  await button('Next').click();
  await button('Done').click();
  assert.equal(await page.locator('.tour-card').count(), 0);
  assert.equal(await page.locator('#main').evaluate((el) => el.inert), false);
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before);
  await button('Quick guide').click();
  await button(captureName).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.tour-card').count(), 0);
});

for (const [width, height] of [[390, 844], [844, 390], [1280, 800]]) {
  test(`tour avoids hiding highlighted upload at ${width} × ${height}`, async (t) => {
    const page = await openPhone(t);
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Quick guide' }).click();
    await page.getByRole('button', { name: captureName, exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('dialog', { name: 'Choose an image' }).waitFor();
    const card = await page.locator('.tour-card').boundingBox();
    const spot = await page.locator('.tour-spotlight').boundingBox();
    const overlap = Math.max(0, Math.min(card.x + card.width, spot.x + spot.width) - Math.max(card.x, spot.x)) * Math.max(0, Math.min(card.y + card.height, spot.y + spot.height) - Math.max(card.y, spot.y));
    assert.equal(overlap, 0, `card covers highlight: ${JSON.stringify({ card, spot })}`);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    assert.equal(await page.locator('.tour-example-board').count(), 1);
  });
}

import { test, expect } from '@playwright/test';
import { installHost } from './host-fixture.js';

test('editor warns about a local HTTP generation endpoint on an HTTPS catalog', async ({ page, context }) => {
  const id = 'connection:123e4567-e89b-42d3-a456-426614174099';
  const connection = { schema:1, id, label:'Fixture Gateway', protocol:'openai-images', baseUrl:'https://catalog.fixture.invalid', modelsPath:'/v1/models', generationPath:'/v1/images/generations', credentialRef:null, enabled:true, generationMethods:{ 'openai-images':{ baseUrl:'http://127.0.0.1:8188', generationPath:'/v1/images/generations' }, 'gemini-compatible':{ baseUrl:'https://gemini.fixture.invalid' } } };
  const host = await installHost({ page, context, initialSettings:{ provider:id, custom_connections:{ schema:1, connections:{ [id]:connection }, models:{ [id]:[] }, evidence:{}, modelEvidence:{}, confirmations:{} } } });
  await host.load();
  await page.locator('#cig_edit_connection').click();
  const warning = page.locator('#cig_custom_connection_local_warning');
  await expect(warning).toBeVisible();
  await expect(warning).toContainText(/HTTP|loopback/i);
  expect(host.unexpected).toEqual([]);
  expect(host.providerCalls).toHaveLength(0);
});

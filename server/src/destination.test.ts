import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveDestinationSync, searchDestinationSuggestions } from '../../web/src/utils/destinationEn.ts';
import { cityHighlights } from '../../web/src/data/cityHighlights.ts';
import { isKyotoDestination } from '../../web/src/data/exploreCatalog.ts';

test('fallback content respects explicit qualifiers and never maps nearby cities to a different destination', () => {
  assert.equal(cityHighlights('Paris, Texas').length, 0);
  assert.equal(cityHighlights('Paris, France').length, 2);
  assert.equal(isKyotoDestination('京都，日本'), true);
  assert.equal(isKyotoDestination('东京都'), false);
  assert.equal(resolveDestinationSync('奥斯陆').displayLabel, '奥斯陆');
});

test('destination submission accepts cities outside the suggestion catalog', () => {
  for (const input of ['里昂', '布鲁日', 'Lyon', 'Aix-en-Provence', 'Saint-Jean-Pied-de-Port',
    'São Paulo', 'Łódź', 'Reykjavík', 'กรุงเทพมหานคร', 'تهران', '東京', 'Sankt Johann in Tirol']) {
    const result = resolveDestinationSync(input);
    assert.equal(result.valid, true, input);
    assert.equal(result.displayLabel, input, input);
    assert.equal(result.correctedFrom, undefined, input);
  }
});

test('explicit administrative regions survive destination submission', () => {
  for (const input of ['Paris, Texas', 'Paris, Ontario, Canada', '巴黎，法国', '巴黎，得克萨斯州',
    'Portland, Maine', 'San José, Costa Rica', 'London, Ontario']) {
    assert.equal(resolveDestinationSync(input).displayLabel, input);
    assert.deepEqual(searchDestinationSuggestions(input), []);
  }
});

test('only exact names and explicit aliases expand without choosing a suggestion', () => {
  assert.equal(resolveDestinationSync('巴黎').displayLabel, '巴黎，法国');
  assert.equal(resolveDestinationSync('kyto').displayLabel, '京都，日本');
  assert.equal(resolveDestinationSync('san francisco').displayLabel, '旧金山，美国');
  assert.equal(resolveDestinationSync('上嗨').displayLabel, '上海，中国');
  assert.ok(searchDestinationSuggestions('Pari').some((entry) => entry.zh === '巴黎'));
  assert.equal(resolveDestinationSync('Pari').displayLabel, 'Pari');
  assert.equal(resolveDestinationSync('尼斯湖').displayLabel, '尼斯湖');
  assert.equal(resolveDestinationSync('巴黎附近').displayLabel, '巴黎附近');
});

test('obviously invalid destination input is rejected before discovery', () => {
  for (const input of ['', '12345', '!!!!', 'aaaa', '啊啊啊', 'qwerty', 'asdfg', 'test', 'xkcdz',
    '随便', '火星', 'https://example.com', 'Paris\nFrance', 'Paris,', 'Paris, 12345', 'x'.repeat(121)]) {
    assert.equal(resolveDestinationSync(input).valid, false, JSON.stringify(input));
  }
});

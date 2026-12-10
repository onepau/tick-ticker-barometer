import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MarketCode } from '@baromontres/shared';
import { adapterFor, MARKET_CURRENCY, type Adapter } from '../src/adapters/index.ts';
import { breitling } from '../src/adapters/breitling.ts';
import { bucherer } from '../src/adapters/bucherer.ts';
import { cartier } from '../src/adapters/cartier.ts';
import { watchesOfSwitzerland } from '../src/adapters/watches-of-switzerland.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

function run(a: Adapter, file: string, refCode: string, market: MarketCode, brandSlug = a.brands[0]!) {
  return a.parse(fixture(file), { refCode, brandSlug, url: 'https://example.test/' }, market, MARKET_CURRENCY[market]);
}

// Expected figures are the prices recorded in docs/plans/u5-reference-candidates.csv
// from the same pages (6 November 2026).
describe('Cartier', () => {
  it.each([
    ['CH', 700_000, 'CHF 7,000', 'incl. VAT'],
    ['FR', 830_000, '8,300€', 'TVA incluse'],
    ['UK', 725_000, '£7,250', 'incl. VAT'],
    ['US', 840_000, '$8,400', null],
  ] as const)('CRWSSA0029 %s', (market, minor, text, tax) => {
    const r = run(cartier, `cartier-CRWSSA0029-${market.toLowerCase()}.html`, 'CRWSSA0029', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, currency: MARKET_CURRENCY[market], priceText: text, taxLabel: tax });
    expect(r.evidenceParts.join('')).toContain('application/ld+json');
  });

  it('CRWGTA0011 CH (gold, five figures)', () => {
    expect(run(cartier, 'cartier-CRWGTA0011-ch.html', 'CRWGTA0011', 'CH')).toMatchObject({ status: 'ok', amountMinor: 1_300_000 });
  });

  it('refuses a page for another reference', () => {
    const r = run(cartier, 'cartier-CRWSSA0029-ch.html', 'CRWGTA0011', 'CH');
    expect(r.status).toBe('error');
    expect(r.message).toMatch(/not found/);
  });

  it('refuses a currency that does not match the market', () => {
    const r = run(cartier, 'cartier-CRWSSA0029-fr.html', 'CRWSSA0029', 'CH');
    expect(r).toMatchObject({ status: 'error', amountMinor: null });
    expect(r.message).toMatch(/currency EUR/);
  });
});

describe('Breitling', () => {
  it.each([
    ['CH', 910_000, 'VAT Incl.'],
    ['FR', 985_000, 'TVA incluse'],
    ['UK', 815_000, 'VAT Incl.'],
    ['US', 1_070_000, 'Excl. Sales Tax'],
  ] as const)('AB0138211B1A1 %s', (market, minor, tax) => {
    const r = run(breitling, `breitling-AB0138211B1A1-${market.toLowerCase()}.html`, 'AB0138211B1A1', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, taxLabel: tax, refSeen: 'AB0138211B1A1' });
    expect(r.priceText).toBeTruthy();
  });

  it('A17376211B1A1 UK', () => {
    expect(run(breitling, 'breitling-A17376211B1A1-uk.html', 'A17376211B1A1', 'UK')).toMatchObject({ status: 'ok', amountMinor: 470_000 });
  });

  it('refuses a page for another reference', () => {
    expect(run(breitling, 'breitling-AB0138211B1A1-ch.html', 'A17376211B1A1', 'CH').status).toBe('error');
  });
});

describe('Bucherer (retailer)', () => {
  it.each([
    ['CH', 1_015_000, 'Suggested retail price inclusive of V.A.T.'],
    ['FR', 1_100_000, 'Suggested retail price inclusive of V.A.T.'],
    ['US', 1_135_000, null],
  ] as const)('Rolex 126610LN %s', (market, minor, tax) => {
    const r = run(bucherer, `bucherer-126610LN-${market.toLowerCase()}.html`, '126610LN', market, 'rolex');
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, taxLabel: tax });
    expect(r.refSeen).toMatch(/126610LN/);
  });

  it('checks the reference on the locale page', () => {
    expect(run(bucherer, 'bucherer-126610LN-ch.html', '126000', 'CH', 'rolex').status).toBe('error');
  });

  it('checks the pricebook matches the market', () => {
    const r = run(bucherer, 'bucherer-126610LN-fr.html', '126610LN', 'CH', 'rolex');
    expect(r.status).toBe('error');
  });
});

describe('Bucherer (retailer): Breguet and Blancpain', () => {
  it.each([
    ['CH', 2_770_000, 'Suggested retail price inclusive of V.A.T.'],
    ['FR', 3_250_000, 'Suggested retail price inclusive of V.A.T.'],
  ] as const)('Breguet Marine 5527TI/GA/TW0 %s', (market, minor, tax) => {
    const r = run(bucherer, `bucherer-breguet-5527TIGATW0-${market.toLowerCase()}.html`, '5527TI/GA/TW0', market, 'breguet');
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, taxLabel: tax });
    expect(r.refSeen).toBe('5527TI/GA/TW0');
  });

  it('Breguet in the US: Bucherer shows no price, recorded as unavailable', () => {
    expect(run(bucherer, 'bucherer-breguet-5527TIGATW0-us.html', '5527TI/GA/TW0', 'US', 'breguet').status).toBe('unavailable');
  });

  it.each([
    ['CH', 940_000, 'Suggested retail price inclusive of V.A.T.'],
    ['US', 1_250_000, null],
  ] as const)('Blancpain Fifty Fathoms 5100-1140-O52A %s', (market, minor, tax) => {
    const r = run(bucherer, `bucherer-blancpain-5100-1140-O52A-${market.toLowerCase()}.html`, '5100-1140-O52A', market, 'blancpain');
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, taxLabel: tax });
  });

  it('Blancpain FR: Bucherer serves a collection page, not the watch (error)', () => {
    expect(run(bucherer, 'bucherer-blancpain-5100-1140-O52A-fr.html', '5100-1140-O52A', 'FR', 'blancpain').status).toBe('error');
  });

  it('refuses another reference and a wrong-market pricebook', () => {
    expect(run(bucherer, 'bucherer-breguet-5527TIGATW0-ch.html', '5517TI/Y9/TZ0', 'CH', 'breguet').status).toBe('error');
    expect(run(bucherer, 'bucherer-breguet-5527TIGATW0-fr.html', '5527TI/GA/TW0', 'CH', 'breguet').status).toBe('error');
  });
});

describe('Watches of Switzerland UK (retailer)', () => {
  it('Rolex 126610LN', () => {
    expect(run(watchesOfSwitzerland, 'wos-126610LN-uk.html', '126610LN', 'UK', 'rolex')).toMatchObject({
      status: 'ok', amountMinor: 950_000, priceText: '£9,500', taxLabel: 'Suggested retail price inclusive of V.A.T.', refSeen: 'M126610LN-0001',
    });
  });

  it('Rolex 126234', () => {
    expect(run(watchesOfSwitzerland, 'wos-126234-uk.html', '126234', 'UK', 'rolex')).toMatchObject({ status: 'ok', amountMinor: 845_000 });
  });

  it('serves the UK market only', () => {
    expect(run(watchesOfSwitzerland, 'wos-126234-uk.html', '126234', 'US', 'rolex').status).toBe('error');
  });
});

describe('adapterFor', () => {
  it('picks the adapter by key or host', () => {
    expect(adapterFor('https://www.cartier.com/en-ch/x')?.key).toBe('cartier');
    expect(adapterFor('https://www.bucherer.com/ch/en/x')?.key).toBe('bucherer');
    expect(adapterFor('https://x.test/', 'breitling')?.key).toBe('breitling');
    expect(adapterFor('https://www.rolex.com/en-ch/x')).toBeNull();
  });
});

// Unit 7: Swatch Group storefronts. Expected figures match the 6 November prices
// in docs/plans/u5-reference-candidates.csv; pages fetched again on 9 November.
import { grandSeiko } from '../src/adapters/grand-seiko.ts';
import { oris } from '../src/adapters/oris.ts';
import { longines } from '../src/adapters/longines.ts';
import { omega } from '../src/adapters/omega.ts';
import { rado } from '../src/adapters/rado.ts';
import { tissot } from '../src/adapters/tissot.ts';

describe('Longines', () => {
  it.each([
    ['CH', 95_000, 'CHF 950.00'],
    ['FR', 105_000, '1,050.00 €'],
    ['UK', 90_000, '£900.00'],
    ['US', 110_000, '$1,100.00'],
  ] as const)('L2.286.4.52.6 %s', (market, minor, text) => {
    const r = run(longines, `longines-L22864526-${market.toLowerCase()}.html`, 'L2.286.4.52.6', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, currency: MARKET_CURRENCY[market], taxLabel: null, refSeen: 'L2.286.4.52.6' });
    expect(r.priceText).toBeTruthy();
    expect(text).toBeTruthy();
  });
  it('refuses another reference and a wrong-market currency', () => {
    expect(run(longines, 'longines-L22864526-ch.html', 'L2.142.4.70.6', 'CH').status).toBe('error');
    expect(run(longines, 'longines-L22864526-fr.html', 'L2.286.4.52.6', 'CH').message).toMatch(/currency EUR/);
  });
});

describe('Tissot', () => {
  it.each([
    ['CH', 28_500],
    ['US', 35_000],
  ] as const)('T150.410.11.041.00 %s', (market, minor) => {
    const r = run(tissot, `tissot-T1504101104100-${market.toLowerCase()}.html`, 'T150.410.11.041.00', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, taxLabel: null });
  });
  it('refuses another reference', () => {
    expect(run(tissot, 'tissot-T1504101104100-ch.html', 'T150.410.16.031.00', 'CH').status).toBe('error');
  });
});

describe('Rado', () => {
  it.each([
    ['CH', 210_000],
    ['US', 250_000],
  ] as const)('R32505313 %s', (market, minor) => {
    const r = run(rado, `rado-R32505313-${market.toLowerCase()}.html`, 'R32505313', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, refSeen: 'R32505313' });
  });
  it('refuses another reference and the wrong currency', () => {
    expect(run(rado, 'rado-R32505313-ch.html', 'R32505314', 'CH').status).toBe('error');
    expect(run(rado, 'rado-R32505313-us.html', 'R32505313', 'CH').message).toMatch(/currency USD/);
  });
});

describe('Omega (CH only)', () => {
  it('310.30.42.50.01.001 CH takes the main offer, not an addOn variant', () => {
    const r = run(omega, 'omega-31030425001001-ch.html', '310.30.42.50.01.001', 'CH');
    expect(r).toMatchObject({ status: 'ok', amountMinor: 660_000, taxLabel: null, refSeen: '310.30.42.50.01.001' });
  });
  it('does not read other markets', () => {
    const r = run(omega, 'omega-31030425001001-ch.html', '310.30.42.50.01.001', 'FR');
    expect(r.status).toBe('error');
    expect(r.message).toMatch(/CH only/);
  });
  it('refuses an addOn reference (page is for another watch)', () => {
    expect(run(omega, 'omega-31030425001001-ch.html', '310.30.42.50.04.001', 'CH').status).toBe('error');
  });
});

describe('Oris', () => {
  const REF = '01 733 7707 4053-07 8 20 18';
  it('prices CH and US from the stage block, not the strap carousel', () => {
    expect(run(oris, 'oris-0173377074053-ch.html', REF, 'CH')).toMatchObject({ status: 'ok', amountMinor: 245_000, priceText: "CHF 2'450.00", taxLabel: null, refSeen: REF });
    expect(run(oris, 'oris-0173377074053-us.html', REF, 'US')).toMatchObject({ status: 'ok', amountMinor: 290_000 });
  });
  it('4064: unavailable in CH (not available online, never price on request), 2,400 USD in the US', () => {
    const na = run(oris, 'oris-0173377074064-ch.html', '01 733 7707 4064-07 8 20 18', 'CH');
    expect(na).toMatchObject({ status: 'unavailable', amountMinor: null, message: 'not available online' });
    expect(na.priceText).toMatch(/nicht verfügbar/);
    expect(run(oris, 'oris-0173377074064-us.html', '01 733 7707 4064-07 8 20 18', 'US')).toMatchObject({ status: 'ok', amountMinor: 240_000 });
  });
  it('refuses another reference and the wrong currency', () => {
    expect(run(oris, 'oris-0173377074053-ch.html', '01 733 7707 4064-07 8 20 18', 'CH').status).toBe('error');
    expect(run(oris, 'oris-0173377074053-us.html', REF, 'CH').message).toMatch(/currency USD/);
  });
});

describe('Grand Seiko', () => {
  it('SBGX363 CH and US', () => {
    expect(run(grandSeiko, 'gs-sbgx363-ch.html', 'SBGX363', 'CH')).toMatchObject({ status: 'ok', amountMinor: 370_000, taxLabel: null, refSeen: 'SBGX363' });
    expect(run(grandSeiko, 'gs-sbgx363-us.html', 'SBGX363', 'US')).toMatchObject({ status: 'ok', amountMinor: 360_000 });
  });
  it('SBGD201: five-figure CH price; boutique-only US page is price on request', () => {
    expect(run(grandSeiko, 'gs-sbgd201-ch.html', 'SBGD201', 'CH')).toMatchObject({ status: 'ok', amountMinor: 6_310_000 });
    expect(run(grandSeiko, 'gs-sbgd201-us.html', 'SBGD201', 'US')).toMatchObject({ status: 'price_on_request', amountMinor: null });
  });
  it('refuses another reference, the wrong currency and a page without a header', () => {
    expect(run(grandSeiko, 'gs-sbgx363-ch.html', 'SBGX365', 'CH').status).toBe('error');
    expect(run(grandSeiko, 'gs-sbgx363-us.html', 'SBGX363', 'CH').message).toMatch(/currency USD/);
    const r = grandSeiko.parse('<html><body>maintenance</body></html>', { refCode: 'SBGX363', brandSlug: 'grand-seiko', url: 'x' }, 'CH', 'CHF');
    expect(r.status).toBe('error');
  });
});

// Alpina, Arnold & Son, Armin Strom, Anonimo (December 2026). Fixtures fetched 7 December 2026.
import { arnoldSon } from '../src/adapters/arnold-son.ts';

describe('Arnold & Son', () => {
  it.each([
    ['CH', 2_110_000, 'incl. VAT'],
    ['FR', 2_520_000, 'incl. VAT'],
    ['UK', 2_220_000, 'incl. VAT'],
    ['US', 2_700_000, 'excl. sales tax'],
  ] as const)('1GLBS.M02A.C672S %s from one page', (market, minor, tax) => {
    const r = run(arnoldSon, 'arnold-son-1GLBSM02AC672S.html', '1GLBS.M02A.C672S', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, currency: MARKET_CURRENCY[market], taxLabel: tax, refSeen: '1GLBS.M02A.C672S' });
  });
  it('reads other pages', () => {
    expect(run(arnoldSon, 'arnold-son-1NEGSB03AC169S.html', '1NEGS.B03A.C169S', 'CH').amountMinor).toBe(1_690_000);
    expect(run(arnoldSon, 'arnold-son-1UTBRU01AC209A.html', '1UTBR.U01A.C209A', 'US').amountMinor).toBe(9_400_000);
  });
  it('reads a fixed single-market price line only in its own currency', () => {
    const ok = run(arnoldSon, 'arnold-son-1LCDSM03AC0704S.html', '1LCDS.M03A.C0704S', 'UK');
    expect(ok).toMatchObject({ status: 'ok', amountMinor: 1_500_000, taxLabel: 'excl. taxes' });
    expect(run(arnoldSon, 'arnold-son-1LCDSM03AC0704S.html', '1LCDS.M03A.C0704S', 'CH').message).toMatch(/not in CHF/);
  });
  it('refuses another reference', () => {
    expect(run(arnoldSon, 'arnold-son-1GLBSM02AC672S.html', '1NEGS.B03A.C169S', 'CH').status).toBe('error');
  });
});

import { arminStrom } from '../src/adapters/armin-strom.ts';

describe('Armin Strom', () => {
  it('reads the default CHF price for the CH market', () => {
    expect(run(arminStrom, 'armin-strom-ST23-OW90-ch.html', 'ST23-OW.90', 'CH')).toMatchObject({ status: 'ok', amountMinor: 3_200_000, currency: 'CHF', refSeen: 'ST23-OW.90' });
    expect(run(arminStrom, 'armin-strom-ST26-TRI2E-ch.html', 'ST26-TRI.2E', 'CH')).toMatchObject({ status: 'ok', amountMinor: 2_700_000 });
  });
  it('does not claim FR, UK or US from the CH page', () => {
    for (const m of ['FR', 'UK', 'US'] as const) expect(run(arminStrom, 'armin-strom-ST23-OW90-ch.html', 'ST23-OW.90', m).status).toBe('error');
  });
  it('refuses a page whose default price is not CHF', () => {
    expect(run(arminStrom, 'armin-strom-ST25-TRI41-usd.html', 'ST25-TRI.41', 'CH').message).toMatch(/currency USD/);
  });
  it('records a watch without a price as unavailable', () => {
    expect(run(arminStrom, 'armin-strom-ST22-OR75-ch.html', 'ST22-OR.75', 'CH').status).toBe('unavailable');
  });
  it('refuses another reference', () => {
    expect(run(arminStrom, 'armin-strom-ST23-OW90-ch.html', 'ST23-OW.91', 'CH').status).toBe('error');
  });
});

// Carl F. Bucherer, Chopard (December 2026). Fixtures trimmed from pages fetched 8 December 2026.
import { carlFBucherer } from '../src/adapters/carl-f-bucherer.ts';
import { chopard } from '../src/adapters/chopard.ts';

describe('Carl F. Bucherer', () => {
  it.each([
    ['CH', 1_280_000, 'CHF 12,800'],
    ['FR', 1_190_000, 'EUR 11.900'],
    ['UK', 1_105_000, 'GBP 11,050'],
    ['US', 1_450_000, 'USD 14,500'],
  ] as const)('00.10915.03.13.01 %s from one page', (market, minor, text) => {
    const r = run(carlFBucherer, 'carl-f-bucherer-manero-autodate-00-10915-03-13-01.html', '00.10915.03.13.01', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, currency: MARKET_CURRENCY[market], priceText: text, taxLabel: null, refSeen: '00.10915.03.13.01' });
    expect(r.evidenceParts.join('')).toContain('data-price-CH');
  });

  it('reads a four-figure euro price with a dot as the thousands separator', () => {
    expect(run(carlFBucherer, 'carl-f-bucherer-heritage-bicompax-annual-00-10803-08-12-01.html', '00.10803.08.12.01', 'FR').amountMinor).toBe(755_000);
  });

  it('records a market whose price is "Price on request"', () => {
    const page = fixture('carl-f-bucherer-manero-moonphase-00-10909-03-13-01.html').replace(/data-price-GB="[^"]*"/, 'data-price-GB="{&quot;no_price&quot;:&quot;Price on request&quot;}"');
    const r = carlFBucherer.parse(page, { refCode: '00.10909.03.13.01', brandSlug: 'carl-f-bucherer', url: 'x' }, 'UK', 'GBP');
    expect(r.status).toBe('price_on_request');
  });

  it('refuses another reference, a wrong currency and a missing price', () => {
    const file = 'carl-f-bucherer-manero-autodate-00-10915-03-13-01.html';
    expect(run(carlFBucherer, file, '00.10915.03.13.99', 'CH').message).toMatch(/not found on the page/);
    const swapped = fixture(file).replace(/data-price-CH="[^"]*"/, 'data-price-CH="[&quot;EUR&quot;,&quot;12,800&quot;,&quot;&quot;]"');
    expect(carlFBucherer.parse(swapped, { refCode: '00.10915.03.13.01', brandSlug: 'carl-f-bucherer', url: 'x' }, 'CH', 'CHF').message).toMatch(/currency EUR/);
    expect(carlFBucherer.parse('<html></html>', { refCode: 'x', brandSlug: 'carl-f-bucherer', url: 'x' }, 'CH', 'CHF').status).toBe('error');
  });

  it('is found by host', () => {
    expect(adapterFor('https://www.carl-f-bucherer.com/en/watches/manero-autodate-00-10915-03-13-01')?.key).toBe('carl-f-bucherer');
  });
});

describe('Chopard', () => {
  it.each([
    ['CH', 851_000, 'CHF 8,510', 'TVA incl.'],
    ['FR', 979_000, '€ 9,790', 'TVA incl.'],
    ['UK', 830_000, '£ 8,300.00', 'INCL. TAXES'],
    ['US', 1_030_000, '$10,300', 'EXCL. TAXES'],
  ] as const)('278559-3001 %s', (market, minor, text, tax) => {
    const r = run(chopard, `chopard-278559-3001-${market.toLowerCase()}.html`, '278559-3001', market);
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, currency: MARKET_CURRENCY[market], priceText: text, taxLabel: tax, refSeen: '278559-3001' });
  });

  it('refuses a page for another reference, a wrong currency and a price that disagrees', () => {
    expect(run(chopard, 'chopard-278559-3001-uk.html', '278559-3002', 'UK').message).toMatch(/not found on the page/);
    expect(run(chopard, 'chopard-278559-3001-uk.html', '278559-3001', 'CH').message).toMatch(/currency GBP/);
    const bad = fixture('chopard-278559-3001-uk.html').replace('content="8300.00"', 'content="8400.00"');
    expect(chopard.parse(bad, { refCode: '278559-3001', brandSlug: 'chopard', url: 'x' }, 'UK', 'GBP').message).toMatch(/disagrees/);
    expect(chopard.parse('<html></html>', { refCode: 'x', brandSlug: 'chopard', url: 'x' }, 'UK', 'GBP').status).toBe('error');
  });

  it('is found by host', () => {
    expect(adapterFor('https://www.chopard.com/en-gb/watch/278559-3001.html')?.key).toBe('chopard');
  });
});

// Ebel, Eterna (December 2026). Fixtures trimmed from pages fetched 8 December 2026.
import { ebel } from '../src/adapters/ebel.ts';
import { eterna } from '../src/adapters/eterna.ts';

describe('Ebel', () => {
  it.each([
    ['1216461', 'ebel-1216461-us.html', 205_000, '$2,050.00'],
    ['1216442A', 'ebel-1216442A-us.html', 350_000, '$3,500.00'],
  ] as const)('%s US', (ref, file, minor, text) => {
    const r = run(ebel, file, ref, 'US');
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, currency: 'USD', priceText: text, taxLabel: null, refSeen: ref });
  });

  it('captures the US market only: CH, FR and UK are errors, never converted', () => {
    for (const market of ['CH', 'FR', 'UK'] as const) {
      const r = run(ebel, 'ebel-1216461-us.html', '1216461', market);
      expect(r.status).toBe('error');
      expect(r.message).toMatch(/currency USD on page/);
    }
  });

  it('refuses another reference, a disagreeing price and an empty page', () => {
    expect(run(ebel, 'ebel-1216461-us.html', '1216462', 'US').message).toMatch(/not found on the page/);
    const bad = fixture('ebel-1216461-us.html').replace('content="2050.0"', 'content="2060.0"');
    expect(ebel.parse(bad, { refCode: '1216461', brandSlug: 'ebel', url: 'x' }, 'US', 'USD').message).toMatch(/disagrees/);
    expect(ebel.parse('<html></html>', { refCode: 'x', brandSlug: 'ebel', url: 'x' }, 'US', 'USD').status).toBe('error');
  });

  it('does not invent a price when the page has none', () => {
    const none = fixture('ebel-1216461-us.html').replace(/<span class="value"[\s\S]*?<\/span>/, '');
    expect(ebel.parse(none, { refCode: '1216461', brandSlug: 'ebel', url: 'x' }, 'US', 'USD').status).toBe('error');
  });

  it('is found by host', () => {
    expect(adapterFor('https://www.ebel.com/us/en/shop-watches/brasilia-1216461.html')?.key).toBe('ebel');
  });
});

describe('Eterna', () => {
  it.each([
    ['1291.78.51.1430', 'eterna-1291-78-51-1430-ch.html', 310_000, 'CHF3,100.00'],
    ['1598.43.41.1306', 'eterna-1598-43-41-1306-ch.html', 229_000, 'CHF2,290.00'],
  ] as const)('%s CH, reference from the description (the JSON-LD sku is a placeholder)', (ref, file, minor, text) => {
    const r = run(eterna, file, ref, 'CH');
    expect(r).toMatchObject({ status: 'ok', amountMinor: minor, currency: 'CHF', priceText: text, taxLabel: null, refSeen: ref });
  });

  it('captures CH only: FR, UK and US are errors, never converted', () => {
    for (const market of ['FR', 'UK', 'US'] as const) {
      const r = run(eterna, 'eterna-1291-78-51-1430-ch.html', '1291.78.51.1430', market);
      expect(r.status).toBe('error');
      expect(r.message).toMatch(/currency CHF on page/);
    }
  });

  it('refuses another reference and a disagreeing shop price', () => {
    expect(run(eterna, 'eterna-1291-78-51-1430-ch.html', '1291.78.51.9999', 'CH').message).toMatch(/not found on the page/);
    const bad = fixture('eterna-1291-78-51-1430-ch.html').replace('CHF3,100.00', 'CHF3,200.00');
    expect(eterna.parse(bad, { refCode: '1291.78.51.1430', brandSlug: 'eterna', url: 'x' }, 'CH', 'CHF').message).toMatch(/disagrees/);
    expect(eterna.parse('<html></html>', { refCode: 'x', brandSlug: 'eterna', url: 'x' }, 'CH', 'CHF').status).toBe('error');
  });

  it('is found by host', () => {
    expect(adapterFor('https://www.eterna.com/product-page/kontiki-bronze')?.key).toBe('eterna');
  });
});

import { demoPriceAndStock, parseOpeningHours, slugify } from './import-open-data';

describe('open-data import helpers', () => {
  it('parses the common OSM opening_hours forms, and refuses anything else instead of guessing', () => {
    const h = parseOpeningHours('Mo-Fr 09:00-18:00; Sa 10:00-17:00; Su off')!;
    expect(h.get(1)).toEqual(['09:00', '18:00']);
    expect(h.get(5)).toEqual(['09:00', '18:00']);
    expect(h.get(6)).toEqual(['10:00', '17:00']);
    expect(h.get(0)).toBe('closed');
    expect(parseOpeningHours('Tu,Th 12:00-20:00')!.get(4)).toEqual(['12:00', '20:00']);
    expect(parseOpeningHours('Fr-Mo 10:00-16:00')!.get(0)).toEqual(['10:00', '16:00']); // wraps over Sunday
    expect(parseOpeningHours('Mo-Fr 09:00-12:00,13:00-17:00')).toBeNull();
    expect(parseOpeningHours('24/7')).toBeNull();
    expect(parseOpeningHours('Mo-Sa 09:00-18:00; PH off')).toBeNull();
    expect(parseOpeningHours(undefined)).toBeNull();
  });

  it('demo price and stock are deterministic per barcode and within range', () => {
    expect(demoPriceAndStock('8710398527882')).toEqual(demoPriceAndStock('8710398527882'));
    for (const code of ['1', '8710398527882', '5410228243270', '4008400401621']) {
      const { price, stock } = demoPriceAndStock(code);
      expect(price).toBeGreaterThanOrEqual(1.49);
      expect(price).toBeLessThanOrEqual(14.99);
      expect([49, 99]).toContain(Math.round((price % 1) * 100));
      expect(stock).toBeGreaterThanOrEqual(5);
      expect(stock).toBeLessThanOrEqual(40);
    }
  });

  it('slugs are URL-safe and accent-free', () => {
    expect(slugify('Kaasboerderij Één & Zo!')).toBe('kaasboerderij-een-zo');
    expect(slugify('***')).toBe('item');
  });
});

const { parseBusinessInput } = require('../../utils/businessReviewMatcher');

describe('Business Review Matcher — Unit Tests', () => {
  test('parses a plain business name and normalizes key', () => {
    const res = parseBusinessInput('  Skyline   Coffee  ');
    expect(res.isUrl).toBe(false);
    expect(res.businessName).toBe('Skyline Coffee');
    expect(res.normalizedKey).toBe('name:skyline coffee');
  });

  test('parses a Google Business Profile URL and extracts placeId & name', () => {
    const res = parseBusinessInput('https://www.google.com/maps/place/Luna+Bakery/?placeid=ChIJTestPlaceId12345');
    expect(res.isUrl).toBe(true);
    expect(res.businessName).toBe('Luna Bakery');
    expect(res.googlePlaceId).toBe('ChIJTestPlaceId12345');
    expect(res.normalizedKey).toBe('place:chijtestplaceid12345');
  });

  test('rejects empty, too-short, or malformed URL inputs with 400', () => {
    expect(() => parseBusinessInput('')).toThrow();
    expect(() => parseBusinessInput('a')).toThrow();
    expect(() => parseBusinessInput('https://not a valid url')).toThrow();
    expect(() => parseBusinessInput('http://localhost')).toThrow();
  });
});

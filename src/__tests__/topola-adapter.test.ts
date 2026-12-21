import type { SimpleData, SimpleIndividual } from '@oaksjs/plugin/types';
import { describe, expect, it } from 'vitest';
import { simpleDataToTopolaModel, simpleDateToTopola } from '../topola-adapter.js';

function makePerson(overrides: Partial<SimpleIndividual> & { id: string }): SimpleIndividual {
  return {
    name: { full: '' },
    sex: 'U',
    famc: [],
    fams: [],
    mediaIds: [],
    ...overrides,
  };
}

describe('simpleDateToTopola', () => {
  it('converts exact dates', () => {
    expect(simpleDateToTopola({ year: 1920, month: 5, day: 14, qualifier: 'exact' })).toEqual({
      date: { year: 1920, month: 5, day: 14 },
    });
    expect(simpleDateToTopola({ year: 1850 })).toEqual({
      date: { year: 1850 },
    });
  });

  it('maps about, calculated, and estimated qualifiers', () => {
    expect(simpleDateToTopola({ year: 1800, qualifier: 'about' })).toEqual({
      date: { year: 1800, qualifier: 'abt' },
    });
    expect(simpleDateToTopola({ year: 1801, qualifier: 'calculated' })).toEqual({
      date: { year: 1801, qualifier: 'cal' },
    });
    expect(simpleDateToTopola({ year: 1802, qualifier: 'estimated' })).toEqual({
      date: { year: 1802, qualifier: 'est' },
    });
  });

  it('converts before, after, between, and from_to ranges', () => {
    expect(simpleDateToTopola({ year: 1900, qualifier: 'before' })).toEqual({
      dateRange: { to: { year: 1900 } },
    });
    expect(simpleDateToTopola({ year: 1900, qualifier: 'after' })).toEqual({
      dateRange: { from: { year: 1900 } },
    });
    expect(
      simpleDateToTopola({
        year: 1900,
        qualifier: 'between',
        end: { year: 1905, month: 3 },
      }),
    ).toEqual({
      dateRange: {
        from: { year: 1900 },
        to: { year: 1905, month: 3 },
      },
    });
    expect(
      simpleDateToTopola({
        year: 1910,
        qualifier: 'from_to',
        end: { year: 1912 },
      }),
    ).toEqual({
      dateRange: {
        from: { year: 1910 },
        to: { year: 1912 },
      },
    });
  });

  it('falls back to raw text when numeric parts are missing and returns undefined for empty dates', () => {
    expect(simpleDateToTopola({ raw: 'Spring 1890' })).toEqual({
      date: { text: 'Spring 1890' },
    });
    expect(simpleDateToTopola({})).toBeUndefined();
    expect(simpleDateToTopola(undefined)).toBeUndefined();
  });
});

describe('simpleDataToTopolaModel', () => {
  it('filters out dangling family and person references', () => {
    const data: SimpleData = {
      individuals: [
        makePerson({
          id: 'I1',
          name: { full: 'Alice Smith', given: 'Alice', surname: 'Smith' },
          sex: 'F',
          famc: ['F_MISSING', 'F1'],
          fams: ['F2', 'F_UNLOADED'],
        }),
        makePerson({
          id: 'I2',
          name: { full: 'Bob Smith', given: 'Bob', surname: 'Smith' },
          sex: 'M',
          fams: ['F1'],
        }),
      ],
      families: [
        {
          id: 'F1',
          husb: 'I2',
          wife: 'I_MISSING',
          children: ['I1', 'I_GHOST'],
        },
        {
          id: 'F2',
          wife: 'I1',
          children: ['I_UNLOADED_CHILD'],
        },
      ],
    };

    const model = simpleDataToTopolaModel(data);
    expect(model.indis).toEqual([
      {
        id: 'I1',
        firstName: 'Alice',
        lastName: 'Smith',
        famc: 'F1',
        fams: ['F2'],
        sex: 'F',
      },
      {
        id: 'I2',
        firstName: 'Bob',
        lastName: 'Smith',
        fams: ['F1'],
        sex: 'M',
      },
    ]);
    expect(model.fams).toEqual([
      {
        id: 'F1',
        husb: 'I2',
        children: ['I1'],
      },
      {
        id: 'F2',
        wife: 'I1',
        children: [],
      },
    ]);
  });

  it('uses localized N.N. fallback for unnamed individuals', () => {
    const data: SimpleData = {
      individuals: [
        makePerson({ id: 'I1', name: { full: '' } }),
        makePerson({ id: 'I2', name: { full: '   ', given: '  ', surname: '' } }),
        makePerson({ id: 'I3', name: { full: 'Mononym' } }),
      ],
      families: [],
    };

    const enModel = simpleDataToTopolaModel(data, 'en');
    expect(enModel.indis[0].firstName).toBe('N.N.');
    expect(enModel.indis[1].firstName).toBe('N.N.');
    expect(enModel.indis[2].firstName).toBe('Mononym');

    const plModel = simpleDataToTopolaModel(data, 'pl');
    expect(plModel.indis[0].firstName).toBe('N.N.');
  });

  it('omits firstName for surname-only individuals instead of duplicating surname', () => {
    const data: SimpleData = {
      individuals: [
        makePerson({ id: 'I1', name: { full: 'Kowalski', surname: 'Kowalski' } }),
        makePerson({ id: 'I2', name: { full: '  ', surname: 'Nowak' } }),
      ],
      families: [],
    };

    const model = simpleDataToTopolaModel(data, 'pl');
    expect(model.indis[0].firstName).toBeUndefined();
    expect(model.indis[0].lastName).toBe('Kowalski');
    expect(model.indis[1].firstName).toBeUndefined();
    expect(model.indis[1].lastName).toBe('Nowak');
  });

  it('preserves confirmed-without-details events, maiden name, and omits images', () => {
    const data: SimpleData = {
      individuals: [
        makePerson({
          id: 'I1',
          name: { full: 'Anna Nowak', given: 'Anna', surname: 'Nowak' },
          alternateNames: [
            { full: 'Anna', surname: '   ' },
            { full: 'Anna Kowalska', given: 'Anna', surname: '  Kowalska  ' },
          ],
          birth: { date: { year: 1950 }, place: 'Warsaw' },
          death: {},
          mediaIds: ['M1'],
          primaryMediaId: 'M1',
        }),
      ],
      families: [],
    };

    const model = simpleDataToTopolaModel(data);
    expect(model.indis[0]).toEqual({
      id: 'I1',
      firstName: 'Anna',
      lastName: 'Nowak',
      maidenName: 'Kowalska',
      fams: [],
      birth: { date: { year: 1950 }, place: 'Warsaw', confirmed: true },
      death: { confirmed: true },
    });
    expect('images' in model.indis[0]).toBe(false);
  });
});

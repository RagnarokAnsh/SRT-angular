import { layOut } from './report';

describe('layOut', () => {
  it('fits each column to its content, within the limits', () => {
    const { columns } = layOut([
      [{ value: 'Abdul Kadir' }, { value: 4, type: Number }],
      [{ value: 'A much longer name for a child' }, null],
    ]);
    expect(columns).toEqual([{ width: 32 }, { width: 8 }]);
  });

  it('wraps text longer than the widest column instead of cutting it off', () => {
    const long = 'Patterns, Vocabulary and expression, Gross motor development, Initiative';
    const { rows, columns } = layOut([[{ value: long }], [{ value: 'Short' }]]);
    expect(columns[0].width).toBe(46);
    expect(rows[0][0]).toMatchObject({ value: long, wrap: true });
    expect(rows[1][0]).toEqual({ value: 'Short' });
  });

  it('lets a long heading wrap rather than widen its column', () => {
    const { columns } = layOut([
      [
        {
          value: 'Comparative analysis (Baseline vs Endline)',
          fontWeight: 'bold',
          backgroundColor: '#E8EEF6',
          wrap: true,
        },
      ],
      [{ value: 'Improved' }],
    ]);
    expect(columns[0].width).toBe(20);
  });

  it('counts a date and a percentage by how they show', () => {
    const { columns } = layOut([
      [
        { value: new Date(Date.UTC(2026, 8, 13)), type: Date, format: 'dd mmm yyyy' },
        { value: 0.07, type: Number, format: '0%' },
      ],
    ]);
    expect(columns).toEqual([{ width: 13 }, { width: 8 }]);
  });
});

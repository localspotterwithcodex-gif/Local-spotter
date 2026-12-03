import { validateSync } from 'class-validator';
import { PasswordPolicy } from './password-policy';

class Sample {
  @PasswordPolicy() password!: string;
}
const errors = (password: string) => validateSync(Object.assign(new Sample(), { password })).flatMap((e) => Object.values(e.constraints ?? {}));

describe('PasswordPolicy', () => {
  it('accepts 6+ characters with lowercase, uppercase and a digit (no special character needed)', () => {
    expect(errors('Abcde1')).toEqual([]);
    expect(errors('Sterk-Wachtw00rd')).toEqual([]);
  });
  it('names each missing requirement', () => {
    expect(errors('Abc1')).toEqual([expect.stringContaining('minimaal 6')]);
    expect(errors('ABCDE1')).toEqual([expect.stringContaining('kleine letter')]);
    expect(errors('abcde1')).toEqual([expect.stringContaining('hoofdletter')]);
    expect(errors('Abcdef')).toEqual([expect.stringContaining('cijfer')]);
  });
  it('caps the length at 72', () => {
    expect(errors('Aa1' + 'x'.repeat(70))).toEqual([expect.stringContaining('maximaal 72')]);
  });
});

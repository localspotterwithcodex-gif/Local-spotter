import { assertWritable, describeDb } from './target';

describe('database target guard', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('names a database as user@host, never with the password', () => {
    expect(describeDb('postgresql://postgres.abc:s3cret@aws-1-eu-west-1.pooler.supabase.com:6543/postgres')).toEqual({ id: 'postgres.abc@aws-1-eu-west-1.pooler.supabase.com', local: false });
    expect(describeDb('postgresql://ci:ci@localhost:5432/ci')).toEqual({ id: 'ci@localhost', local: true });
    expect(describeDb('postgresql://ci:ci@127.0.0.1:5432/ci').local).toBe(true);
    expect(describeDb('not a url')).toEqual({ id: '(no database url)', local: false });
  });

  it('lets local writes through and makes hosted ones name the exact database', () => {
    process.env.DIRECT_URL = 'postgresql://ci:ci@localhost:5432/ci';
    delete process.env.CONFIRM_DB;
    expect(assertWritable('migrate').local).toBe(true);

    process.env.DIRECT_URL = 'postgresql://postgres.abc:pw@aws-1-eu-west-1.pooler.supabase.com:5432/postgres';
    expect(() => assertWritable('migrate')).toThrow('CONFIRM_DB=postgres.abc@aws-1-eu-west-1.pooler.supabase.com');
    process.env.CONFIRM_DB = 'postgres.other@aws-1-eu-west-1.pooler.supabase.com'; // same host, another project
    expect(() => assertWritable('migrate')).toThrow();
    process.env.CONFIRM_DB = 'postgres.abc@aws-1-eu-west-1.pooler.supabase.com';
    expect(assertWritable('migrate').id).toBe('postgres.abc@aws-1-eu-west-1.pooler.supabase.com');
  });
});

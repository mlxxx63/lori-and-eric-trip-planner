import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const MIGRATION = readFileSync(new URL('./migrations/20261224000000_trip_planner.sql', import.meta.url), 'utf8');

/**
 * A Supabase project with another app in it. "owner" stands in for Supabase's postgres role, which is
 * not a superuser. The default privileges are the ones Supabase sets, and they are what the
 * migration has to undo: without them these tests would pass even if it revoked nothing.
 */
const EXISTING_PROJECT = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create role owner nologin;
  grant usage, create on schema public to owner;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges for role owner in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges for role owner in schema public grant all on functions to anon, authenticated, service_role;
  set role owner;
  create table public.other_app (id integer primary key, note text);
  insert into public.other_app values (1, 'keep me');
  create function public.other_function() returns integer language sql as 'select 1';
  reset role;
`;

const ID = 'k3v9q2m7x4b8n1c5z0w6r2t9ha';
const OTHER_ID = 'p7d4f8s1g5h2j6k9m3n0q4r8vb';
const KB = 1024;

const db = new PGlite();

async function as<T>(role: string, run: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`);
  try {
    return await run();
  } finally {
    await db.exec('reset role');
  }
}
const migrate = () => as('owner', () => db.exec(MIGRATION));

type Answer = { status: string; version: number; data?: unknown } | null;

const load = (id: string | null) =>
  as('anon', async () => {
    const { rows } = await db.query<{ answer: Answer }>('select public.trip_planner_load($1) as answer', [id]);
    return rows[0].answer;
  });

/** data is JSON text, so a test can also send what is not an object. */
const saveJson = (id: string | null, data: string | null, base: number | null) =>
  as('anon', async () => {
    const sql = 'select public.trip_planner_save($1, $2::text::jsonb, $3) as answer';
    const { rows } = await db.query<{ answer: Answer }>(sql, [id, data, base]);
    return rows[0].answer;
  });
const save = (id: string, data: object, base: number | null) => saveJson(id, JSON.stringify(data), base);

/** Everything in the project that is not ours, permissions included. */
async function everythingElse() {
  const { rows } = await db.query(`
    select 'relation' as kind, relname::text as name, relacl::text as access, relrowsecurity as rls
      from pg_class where relnamespace = 'public'::regnamespace and relname not like 'trip\\_planner\\_%'
    union all
    select 'function', proname::text, proacl::text, prosecdef
      from pg_proc where pronamespace = 'public'::regnamespace and proname not like 'trip\\_planner\\_%'
    union all select 'default', defaclobjtype::text, defaclacl::text, null from pg_default_acl
    union all select 'schema', nspname::text, nspacl::text, null from pg_namespace where nspname !~ '^pg_'
    union all select 'role', rolname::text, null, rolbypassrls from pg_roles
    union all select 'trigger', tgname::text, null, null from pg_trigger where not tgisinternal
    union all select 'policy', polname::text, null, null from pg_policy
    order by 1, 2`);
  return rows;
}

let before: unknown;
beforeAll(async () => {
  await db.exec(EXISTING_PROJECT);
  before = await everythingElse();
  await migrate();
}, 60_000);
beforeEach(() => db.exec('truncate public.trip_planner_trips'));
afterAll(() => db.close());

describe('the shared project', () => {
  it('changes nothing that belongs to other apps', async () => {
    expect(await everythingElse()).toEqual(before);
    expect((await db.query('select * from public.other_app')).rows).toEqual([{ id: 1, note: 'keep me' }]);
  });

  it('can run the file again without losing trips or opening the table', async () => {
    await save(ID, { plan: 'first' }, null);
    await save(ID, { plan: 'second' }, 1);
    await migrate();
    expect(await load(ID)).toEqual({ data: { plan: 'second' }, version: 2 });
    expect(await everythingElse()).toEqual(before);
    await expect(as('anon', () => db.query('select * from public.trip_planner_trips'))).rejects.toThrow(/permission denied/);
  });
});

describe('the table', () => {
  const statements = [
    'select * from public.trip_planner_trips',
    'select count(*) from public.trip_planner_trips',
    `insert into public.trip_planner_trips (id, data) values ('${OTHER_ID}', '{}')`,
    `update public.trip_planner_trips set data = '{}'`,
    'delete from public.trip_planner_trips',
    'truncate public.trip_planner_trips',
  ];

  it.each(['anon', 'authenticated'].flatMap((role) => statements.map((sql) => [role, sql])))(
    'refuses %s: %s',
    async (role, sql) => {
      await save(ID, { plan: 'safe' }, null);
      await expect(as(role, () => db.query(sql))).rejects.toThrow(/permission denied for table trip_planner_trips/);
      expect(await load(ID)).toEqual({ data: { plan: 'safe' }, version: 1 });
    },
  );

  it('still shows and changes nothing if a grant ever comes back', async () => {
    await save(ID, { plan: 'safe' }, null);
    await db.exec('grant all on public.trip_planner_trips to anon, authenticated');
    try {
      for (const role of ['anon', 'authenticated']) {
        expect((await as(role, () => db.query('select * from public.trip_planner_trips'))).rows).toEqual([]);
        expect((await as(role, () => db.query('delete from public.trip_planner_trips'))).affectedRows).toBe(0);
        const insert = `insert into public.trip_planner_trips (id, data) values ('${OTHER_ID}', '{}')`;
        await expect(as(role, () => db.query(insert))).rejects.toThrow(/row-level security/);
      }
    } finally {
      await migrate();
    }
    const { rows } = await db.query(`select has_table_privilege('anon', 'public.trip_planner_trips', 'select') as open`);
    expect(rows).toEqual([{ open: false }]);
    expect(await load(ID)).toEqual({ data: { plan: 'safe' }, version: 1 });
  });
});

describe('the functions', () => {
  it('are two, run as their owner, have an empty search_path, and are open to anon only', async () => {
    const { rows } = await db.query(`
      select proname::text as name, prosecdef as definer, proconfig as config,
             array(select r from unnest(array['anon', 'authenticated', 'public']) r
                   where has_function_privilege(r, oid, 'execute')) as callers
      from pg_proc where proname like 'trip\\_planner%' order by 1`);
    const shared = { definer: true, config: ['search_path=""'], callers: ['anon'] };
    expect(rows).toEqual([
      { name: 'trip_planner_load', ...shared },
      { name: 'trip_planner_save', ...shared },
    ]);
  });

  it('load needs the exact id', async () => {
    await save(ID, { plan: 'ours' }, null);
    expect(await load(ID)).toEqual({ data: { plan: 'ours' }, version: 1 });
    const guesses = [null, '', '%', `${ID.slice(0, -1)}%`, '_'.repeat(26), ID.slice(0, 25), `${ID} `, ID.toUpperCase(), OTHER_ID, `' or '1'='1`];
    for (const guess of guesses) expect(await load(guess), String(guess)).toBeNull();
  });

  it('save starts at version 1 and counts up while the base matches', async () => {
    expect(await save(ID, { n: 1 }, null)).toEqual({ status: 'saved', version: 1 });
    expect(await save(ID, { n: 2 }, 1)).toEqual({ status: 'saved', version: 2 });
    expect(await save(ID, { n: 3 }, 2)).toEqual({ status: 'saved', version: 3 });
    expect(await load(ID)).toEqual({ data: { n: 3 }, version: 3 });
    const { rows } = await db.query('select updated_at > created_at as moved from public.trip_planner_trips');
    expect(rows).toEqual([{ moved: true }]);
  });

  it('save on an old or invented version writes nothing and returns the current trip', async () => {
    await save(ID, { by: 'Lori' }, null);
    await save(ID, { by: 'Eric' }, 1);
    for (const base of [1, 0, -1, 3, null]) {
      expect(await save(ID, { by: 'late' }, base)).toEqual({ status: 'conflict', version: 2, data: { by: 'Eric' } });
    }
    expect(await load(ID)).toEqual({ data: { by: 'Eric' }, version: 2 });
  });

  it('save with a base answers null when the trip is gone', async () => {
    expect(await save(ID, { by: 'Lori' }, 4)).toBeNull();
    expect(await load(ID)).toBeNull();
  });

  it('two first saves at once: one is stored, the other gets it back to merge', async () => {
    // One connection cannot race itself, so this trigger lets a rival's row land after our insert
    // has begun, which is the moment a "check, then insert" version would fail.
    await db.exec(`
      create function public.rival() returns trigger language plpgsql as $$
      begin
        if pg_trigger_depth() = 1 then
          insert into public.trip_planner_trips (id, data) values (new.id, '{"by": "rival"}');
        end if;
        return new;
      end $$;
      create trigger rival before insert on public.trip_planner_trips for each row execute function public.rival();`);
    try {
      expect(await save(ID, { by: 'us' }, null)).toEqual({ status: 'conflict', version: 1, data: { by: 'rival' } });
    } finally {
      await db.exec('drop function public.rival() cascade');
    }
    expect(await load(ID)).toEqual({ data: { by: 'rival' }, version: 1 });
  });
});

describe('the limits', () => {
  it('refuses ids that are too short to be secret, or absurdly long', async () => {
    for (const id of [null, '', 'short', 'x'.repeat(19), 'x'.repeat(65)]) {
      await expect(save(id as string, {}, null), String(id)).rejects.toThrow(/20 to 64 characters/);
    }
    expect(await save('x'.repeat(20), {}, null)).toEqual({ status: 'saved', version: 1 });
  });

  it('refuses anything but a JSON object', async () => {
    for (const data of [null, 'null', '[]', '"text"', '1', 'true']) {
      await expect(saveJson(ID, data, null), String(data)).rejects.toThrow(/must be a JSON object/);
    }
  });

  it('refuses more than 256 KB, counted in bytes, on first and later saves', async () => {
    const sized = (bytes: number) => ({ x: 'x'.repeat(bytes - '{"x": ""}'.length) });
    expect(await save(ID, sized(256 * KB), null)).toEqual({ status: 'saved', version: 1 });
    await expect(save(ID, sized(256 * KB + 1), 1)).rejects.toThrow(/over 256 KB/);
    await expect(save(OTHER_ID, { x: 'é'.repeat(130 * KB) }, null)).rejects.toThrow(/over 256 KB/);
    expect(await load(OTHER_ID)).toBeNull();
  });

  it('stops new trips before strangers can fill the shared database, but keeps saving existing ones', { timeout: 60_000 }, async () => {
    await save(ID, { by: 'Lori' }, null);
    await db.exec(`
      alter table public.trip_planner_trips alter column data set storage external;
      insert into public.trip_planner_trips (id, data)
        select 'stranger-' || n || '-xxxxxxxxxxxxxxx', jsonb_build_object('x', repeat('x', 11 * 1024 * 1024))
        from generate_series(1, 5) n;
      alter table public.trip_planner_trips alter column data set storage extended;`);
    await expect(save(OTHER_ID, { by: 'new' }, null)).rejects.toThrow(/no room for new trips/);
    expect(await save(ID, { by: 'Eric' }, 1)).toEqual({ status: 'saved', version: 2 });
    expect(await save(ID, { by: 'late' }, null)).toEqual({ status: 'conflict', version: 2, data: { by: 'Eric' } });
    await db.exec(`delete from public.trip_planner_trips where id like 'stranger%'`);
    expect(await save(OTHER_ID, { by: 'new' }, null)).toEqual({ status: 'saved', version: 1 });
  });
});

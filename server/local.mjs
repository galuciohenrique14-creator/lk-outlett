import { PGlite } from '@electric-sql/pglite'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const migrations = new URL('../supabase/migrations/', import.meta.url)

export function createLocalStore() {
  let pending
  async function open() {
    const directory = new URL('../.local/', import.meta.url)
    await mkdir(directory, { recursive: true })
    const database = await PGlite.create({ dataDir: fileURLToPath(new URL('store/', directory)) })
    await database.exec(`
      create schema if not exists auth;
      create or replace function auth.jwt() returns jsonb language sql stable as
        'select coalesce(nullif(current_setting(''request.jwt.claims'', true), ''''), ''{}'')::jsonb';
      do $$ begin create role anon; exception when duplicate_object then null; end $$;
      do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
      do $$ begin create role service_role bypassrls; exception when duplicate_object then null; end $$;
      grant usage on schema auth to anon, authenticated;
      create table if not exists public.lk_local_migrations (name text primary key);
    `)
    for (const name of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) {
      await database.transaction(async tx => {
        if ((await tx.query('select 1 from lk_local_migrations where name = $1', [name])).rows.length) return
        await tx.exec(await readFile(new URL(name, migrations), 'utf8'))
        await tx.query('insert into lk_local_migrations values ($1)', [name])
      })
    }
    await database.exec(await readFile(new URL('../supabase/seed.sql', import.meta.url), 'utf8'))
    await database.exec("insert into lk_coupons (code,discount_percent) values ('LK10',10) on conflict do nothing")
    return database
  }

  return {
    async query(sql, values) {
      pending ??= open().catch(error => { pending = undefined; throw error })
      return (await (await pending).query(sql, values)).rows
    },
    async close() { if (pending) await (await pending).close() },
  }
}



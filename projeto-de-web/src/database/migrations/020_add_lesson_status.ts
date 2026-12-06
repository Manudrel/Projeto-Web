import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('lessons', (table) => {
    table.string('status', 10).notNullable().defaultTo('ACTIVE');
  });
  await knex.raw(
    "ALTER TABLE lessons ADD CONSTRAINT lessons_status_check CHECK (status IN ('ACTIVE', 'INACTIVE'))",
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE lessons DROP CONSTRAINT lessons_status_check');
  await knex.schema.alterTable('lessons', (table) => {
    table.dropColumn('status');
  });
}

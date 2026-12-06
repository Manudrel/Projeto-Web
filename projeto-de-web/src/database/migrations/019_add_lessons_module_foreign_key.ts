import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('lessons', (table) => {
    table
      .foreign('module_id', 'lessons_module_id_foreign')
      .references('id')
      .inTable('modules')
      .onDelete('RESTRICT')
      .onUpdate('CASCADE');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('lessons', (table) => {
    table.dropForeign('module_id', 'lessons_module_id_foreign');
  });
}

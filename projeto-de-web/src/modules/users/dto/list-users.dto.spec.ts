import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListUsersDto } from './list-users.dto.js';

describe('ListUsersDto pagination', () => {
  it('applies pagination defaults', () => {
    const filters = plainToInstance(ListUsersDto, {});
    expect(filters.page).toBe(1);
    expect(filters.limit).toBe(10);
  });

  it('accepts valid page and limit parameters', async () => {
    const filters = plainToInstance(ListUsersDto, { page: '3', limit: '25' });
    expect(await validate(filters)).toHaveLength(0);
  });

  it.each([
    { page: '0', limit: '10' },
    { page: '1.5', limit: '10' },
    { page: '1', limit: '0' },
    { page: '1', limit: '101' },
    { page: 'invalid', limit: '10' },
  ])('rejects invalid pagination parameters: %o', async (input) => {
    const filters = plainToInstance(ListUsersDto, input);
    expect(await validate(filters)).not.toHaveLength(0);
  });
});

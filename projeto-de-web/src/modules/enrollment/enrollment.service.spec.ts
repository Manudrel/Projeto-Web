import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { EnrollmentService } from './enrollment.service.js';

describe('EnrollmentService', () => {
  const repository = {
    findAll: vi.fn(),
    findUserStatus: vi.fn(),
    findCoursePublication: vi.fn(),
    findOpenEnrollmentByUserAndCourse: vi.fn(),
    create: vi.fn(),
  };
  const service = new EnrollmentService(repository as never);
  const student = { id: 12, profile: { role: 'STUDENT' }, permissions: ['enrollments:read'] } as never;
  const admin = { id: 1, profile: { role: 'ADMIN' }, permissions: ['enrollments:read'] } as never;

  beforeEach(() => vi.clearAllMocks());

  it('restricts a student list to the authenticated student', () => {
    service.findAll({ page: 1, limit: 10 } as never, student);
    expect(repository.findAll).toHaveBeenCalledWith({ page: 1, limit: 10 }, { userId: 12 });
  });

  it('rejects a student request for another user’s enrollments', () => {
    expect(() => service.findAll({ page: 1, limit: 10, userId: 2 } as never, student))
      .toThrow(ForbiddenException);
    expect(repository.findAll).not.toHaveBeenCalled();
  });

  it('keeps administrator access to all enrollments', () => {
    const filters = { page: 1, limit: 10, userId: 2 } as never;
    service.findAll(filters, admin);
    expect(repository.findAll).toHaveBeenCalledWith(filters);
  });

  it('returns 403 for enrollment of an inactive user', async () => {
    repository.findUserStatus.mockResolvedValue({ status: 'INACTIVE' });
    repository.findCoursePublication.mockResolvedValue({ isPublished: true, instructorId: 5 });
    repository.findOpenEnrollmentByUserAndCourse.mockResolvedValue(null);
    await expect(service.create({ userId: 2, courseId: 3 } as never, admin))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns 422 for enrollment in an unpublished course', async () => {
    repository.findUserStatus.mockResolvedValue({ status: 'ACTIVE' });
    repository.findCoursePublication.mockResolvedValue({ isPublished: false, instructorId: 5 });
    repository.findOpenEnrollmentByUserAndCourse.mockResolvedValue(null);
    await expect(service.create({ userId: 2, courseId: 3 } as never, admin))
      .rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

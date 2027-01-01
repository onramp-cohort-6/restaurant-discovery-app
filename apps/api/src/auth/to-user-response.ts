import type { User } from '@repo/db';
import type { UserResponse } from '@repo/contracts';
import { fullName } from '../common/person-name';

/**
 * Maps a database user to the shape exposed on the wire
 */
export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: fullName(user),
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    isConfirmed: user.isConfirmed,
  };
}

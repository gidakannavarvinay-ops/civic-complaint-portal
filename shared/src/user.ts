import type { Role } from './role.js';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  wardId?: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateUserInput = Omit<User, 'id' | 'createdAt' | 'updatedAt'> & {
  password: string;
};

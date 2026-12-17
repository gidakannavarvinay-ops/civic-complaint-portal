export interface Ward {
  id: string;
  name: string;
  code: string;
  zone?: string;
  officerId?: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateWardInput = Omit<Ward, 'id' | 'createdAt' | 'updatedAt'>;

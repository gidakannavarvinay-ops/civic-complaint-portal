import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';

const accounts = [
  {
    name: 'Civic QA Citizen',
    email: 'citizen.qa@example.invalid',
    role: 'citizen' as const,
    password: process.env.QA_CITIZEN_PASSWORD,
  },
  {
    name: 'Civic QA Admin',
    email: 'admin.qa@example.invalid',
    role: 'admin' as const,
    password: process.env.QA_ADMIN_PASSWORD,
  },
];

async function seedTestAccounts(): Promise<void> {
  if (
    accounts.some((account) => typeof account.password !== 'string' || account.password.length < 12)
  ) {
    throw new Error(
      'Set QA_CITIZEN_PASSWORD and QA_ADMIN_PASSWORD to values at least 12 characters long.',
    );
  }

  await connectDB();
  for (const account of accounts) {
    const passwordHash = await bcrypt.hash(account.password!, 12);
    await User.updateOne(
      { email: account.email },
      {
        $set: {
          name: account.name,
          email: account.email,
          passwordHash,
          role: account.role,
          isActive: true,
        },
      },
      { upsert: true },
    );
    console.log(`Seeded ${account.role} QA account: ${account.email}`);
  }
}

seedTestAccounts()
  .catch((error: unknown) => {
    console.error(
      'Failed to seed QA accounts:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

import bcrypt from 'bcryptjs';
import mongoose, { Schema, model } from 'mongoose';

export type UserRole = 'citizen' | 'ward_officer' | 'admin';

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  wardId?: mongoose.Types.ObjectId;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  lastLogin?: Date;
  refreshTokenHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>;
}

type UserModel = mongoose.Model<IUser, object, UserMethods>;

const UserSchema = new Schema<IUser, UserModel, UserMethods>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, minlength: 8 },
    role: { type: String, enum: ['citizen', 'ward_officer', 'admin'], required: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward' },
    phone: { type: String, trim: true },
    avatar: { type: String },
    isActive: { type: Boolean, default: true },
    lastLogin: { type: Date },
    refreshTokenHash: { type: String },
  },
  {
    timestamps: true,
  },
);

UserSchema.methods.comparePassword = function (candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

// Indexes
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ wardId: 1 });

export const User = model<IUser, UserModel>('User', UserSchema);

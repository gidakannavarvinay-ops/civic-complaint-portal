import mongoose from 'mongoose';

export function newObjectId(): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId();
}

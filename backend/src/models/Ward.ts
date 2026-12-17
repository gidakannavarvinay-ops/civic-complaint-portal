import mongoose, { Schema, model } from 'mongoose';

export interface IWard {
  number: string;
  name: string;
  boundaries?: {
    type: 'Polygon';
    coordinates: number[][][];
  };
  officerId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const WardSchema = new Schema<IWard>(
  {
    number: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    boundaries: {
      type: { type: String, enum: ['Polygon'] },
      coordinates: { type: [[[Number]]] },
    },
    officerId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
  },
);

// Indexes
WardSchema.index({ number: 1 }, { unique: true });
WardSchema.index({ officerId: 1 });
WardSchema.index({ boundaries: '2dsphere' });

export const Ward = model<IWard>('Ward', WardSchema);

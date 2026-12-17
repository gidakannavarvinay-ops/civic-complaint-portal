import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { runSlaEscalationCheck } from './sla-escalation.js';

async function main(): Promise<void> {
  try {
    await connectDB();
    const escalated = await runSlaEscalationCheck();
    console.log(`SLA escalation run complete. Escalated ${escalated} complaint(s).`);
  } catch (error) {
    console.error('SLA escalation cron run failed:', error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void main();

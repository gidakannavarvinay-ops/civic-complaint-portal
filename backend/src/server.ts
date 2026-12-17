import { app } from './app.js';
import { connectDB } from './config/db.js';
import { config } from './config/index.js';
import { startSlaEscalationJob } from './jobs/sla-escalation.js';

async function startServer(): Promise<void> {
  try {
    await connectDB();
    startSlaEscalationJob();
    app.listen(config.port, () => {
      console.log(`Backend server listening on http://localhost:${config.port}`);
    });
  } catch (error) {
    console.error('Failed to start backend server:', error);
    process.exit(1);
  }
}

void startServer();

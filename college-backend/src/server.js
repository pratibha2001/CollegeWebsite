import 'dotenv/config';
import app from './app.js';
import { startOutboxWorker } from './shared/outbox.worker.js';
import { startNotificationSender } from './modules/common/notification.service.js';


const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API on http://localhost:${port}`));

startOutboxWorker();
startNotificationSender();
import express from 'express';
import dotenv from 'dotenv';
import countryRoutes from './routes/countryRoutes';
import { initDb } from './db'; // adjust relative path if needed

dotenv.config();
const app = express();
app.use(express.json());
app.use('/countries', countryRoutes);

const PORT = process.env.PORT || 5000;
initDb().then(() => {
  app.listen(PORT, () => console.log(`Server running on ${PORT}`));
}).catch(err => { console.error(err); process.exit(1); });



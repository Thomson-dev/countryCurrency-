import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const PORT = process.env.PORT || 3000;
const BASE = `http://localhost:${PORT}`;

async function run() {
  try {
    console.log(`POST ${BASE}/countries/refresh`);
    const res = await axios.post(`${BASE}/countries/refresh`, {}, { timeout: 120000 });
    console.log('status:', res.status);
    console.log('data:', JSON.stringify(res.data, null, 2));
  } catch (err: any) {
    if (err.response) {
      console.error('HTTP error:', err.response.status, err.response.data);
    } else {
      console.error('Error:', err.message || err);
    }
    process.exitCode = 1;
  }
}

run();

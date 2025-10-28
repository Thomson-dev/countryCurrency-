import fs from 'fs';
import { createCanvas } from 'canvas';
import type { Canvas, CanvasRenderingContext2D } from 'canvas';

interface CountryRow {
  name: string;
  // estimated_gdp comes from MySQL DECIMAL and may be returned as a string by the driver
  // accept number|string|null here and coerce before formatting
  estimated_gdp: number | string | null;
}

interface CountRow {
  total: number;
}

interface DB {
  query<T = any>(sql: string): Promise<[T[], unknown]>;
}

export const generateSummaryImage = async (db: DB, timestamp: string): Promise<void> => {
  const [rows] = await db.query<CountryRow>('SELECT name, estimated_gdp FROM countries ORDER BY estimated_gdp DESC LIMIT 5');
  const [countRows] = await db.query<CountRow>('SELECT COUNT(*) AS total FROM countries');
  const total = countRows[0].total;

  const canvas: Canvas = createCanvas(600, 400);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, 600, 400);
  ctx.fillStyle = '#333';
  ctx.font = '20px Arial';
  ctx.fillText(`Total Countries: ${total}`, 50, 50);
  ctx.fillText('Top 5 by Estimated GDP:', 50, 90);

  let y = 130;
  rows.forEach((r, i) => {
    // coerce DECIMAL (string) to number safely
    const raw = r.estimated_gdp;
    let gdpNum = 0;
    if (raw === null || raw === undefined) {
      gdpNum = 0;
    } else if (typeof raw === 'number') {
      gdpNum = raw;
    } else {
      // try parse string
      const parsed = Number(String(raw));
      gdpNum = Number.isFinite(parsed) ? parsed : 0;
    }

    const gdpText = gdpNum === 0 ? 'N/A' : gdpNum.toFixed(2);
    ctx.fillText(`${i + 1}. ${r.name} - ${gdpText}`, 50, y);
    y += 30;
  });

  ctx.fillText(`Last Refresh: ${timestamp}`, 50, 350);

  if (!fs.existsSync('./cache')) fs.mkdirSync('./cache');
  const buffer = canvas.toBuffer('image/png');
  fs.writeFileSync('./cache/summary.png', buffer);
};

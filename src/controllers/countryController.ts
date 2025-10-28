import axios from 'axios';
import {initDb} from '../db';
import { calculateEstimatedGDP } from '../utills/gdpCalculator';
import fs from 'fs';
import { generateSummaryImage } from '../utills/generateSummaryImage';

// Types and interfaces
interface Currency {
    code?: string;
    name?: string;
    symbol?: string;
}

interface CountryAPIResponse {
    name: string;
    capital?: string | null;
    region?: string | null;
    population?: number;
    flag?: string | null;
    currencies?: Currency[] | null;
}

interface CountryRow {
    id?: number;
    name: string;
    capital: string | null;
    region: string | null;
    population: number;
    currency_code: string | null;
    exchange_rate: number | null;
    estimated_gdp: number;
    flag_url: string | null;
    last_refreshed_at?: string;
}

type ExchangeRates = Record<string, number | undefined>;

let lastRefreshedAt: string | null = null;

// POST /countries/refresh
export const refreshCountries = async (req: any, res: any): Promise<void> => {
    interface RatesAPIResponse {
        rates: ExchangeRates;
    }

    const db = await initDb();

    try {
        const countriesRes = await axios.get<CountryAPIResponse[]>(
            'https://restcountries.com/v2/all?fields=name,capital,region,population,flag,currencies'
        );
        const ratesRes = await axios.get<RatesAPIResponse>('https://open.er-api.com/v6/latest/USD');

        const rates: ExchangeRates = ratesRes.data.rates;
        const countries: CountryAPIResponse[] = countriesRes.data;

        for (const c of countries) {
            const name: string = c.name;
            const capital: string | null = c.capital || null;
            const region: string | null = c.region || null;
            const population: number = c.population || 0;
            const flag_url: string | null = c.flag || null;

            let currency_code: string | null = null;
            let exchange_rate: number | null = null;
            let estimated_gdp: number = 0;

            if (c.currencies && c.currencies.length > 0) {
                currency_code = c.currencies[0].code as string | undefined ?? null;
                if (currency_code && rates[currency_code as string]) {
                    exchange_rate = rates[currency_code as string] as number;
                    estimated_gdp = calculateEstimatedGDP(population, exchange_rate);
                }
            }

            await db.query(
                `INSERT INTO countries (name, capital, region, population, currency_code, exchange_rate, estimated_gdp, flag_url)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                 capital = VALUES(capital),
                 region = VALUES(region),
                 population = VALUES(population),
                 currency_code = VALUES(currency_code),
                 exchange_rate = VALUES(exchange_rate),
                 estimated_gdp = VALUES(estimated_gdp),
                 flag_url = VALUES(flag_url),
                 last_refreshed_at = CURRENT_TIMESTAMP`,
                [name, capital, region, population, currency_code, exchange_rate, estimated_gdp, flag_url]
            );
        }

        lastRefreshedAt = new Date().toISOString();

        await generateSummaryImage(db, lastRefreshedAt);

        res.status(200).json({ message: 'Countries refreshed successfully', last_refreshed_at: lastRefreshedAt });
    } catch (error: any) {
        console.error(error.message);
        return res.status(503).json({ error: 'External data source unavailable' });
    }

};


interface QueryParams {
    region?: string;
    currency?: string;
    sort?: string;
}

interface Params {
    name?: string;
}

interface RequestWithQuery {
    query: QueryParams;
    params?: Record<string, string>;
}

interface RequestWithParams {
    params: Params;
    query?: QueryParams;
}

interface ResponseLike {
    status: (code: number) => ResponseLike;
    json: (body: any) => any;
    sendFile?: (path: string, options?: any) => any;
}

interface DB {
    query: (sql: string, params?: any[]) => Promise<any>;
}

export const getCountries = async (req: RequestWithQuery, res: ResponseLike): Promise<void> => {
    try {
        const db: DB = await initDb();
        let query = 'SELECT * FROM countries';
        const { region, currency, sort } = req.query;
        const params: any[] = [];

        if (region || currency) {
            query += ' WHERE';
            if (region) {
                query += ' region = ?';
                params.push(region);
            }
            if (currency) {
                if (region) query += ' AND';
                query += ' currency_code = ?';
                params.push(currency);
            }
        }

        if (sort === 'gdp_desc') query += ' ORDER BY estimated_gdp DESC';
        else if (sort === 'gdp_asc') query += ' ORDER BY estimated_gdp ASC';

        const [rows] = await db.query(query, params);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};



export const getCountry = async (req: RequestWithParams, res: ResponseLike): Promise<void> => {
    try {
        const { name } = req.params;
        const db: DB = await initDb();
        const [rows] = await db.query('SELECT * FROM countries WHERE LOWER(name) = LOWER(?)', [name]);
        if (!rows || rows.length === 0) return res.status(404).json({ error: 'Country not found' });
        res.json(rows[0]);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};



export const deleteCountry = async (req: RequestWithParams, res: ResponseLike): Promise<void> => {
    try {
        const { name } = req.params;
        const db: DB = await initDb();
        const [result] = await db.query('DELETE FROM countries WHERE LOWER(name) = LOWER(?)', [name]);
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Country not found' });
        res.json({ message: `${name} deleted successfully` });
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};






export const getStatus = async (req: RequestWithQuery, res: ResponseLike): Promise<void> => {
    try {
        const db: DB = await initDb();
        // Read count and the most recent last_refreshed_at from the database so status is persistent
        const [rows] = await db.query('SELECT COUNT(*) AS total, MAX(last_refreshed_at) AS last_ref FROM countries');
        const total = rows && rows[0] ? rows[0].total : 0;
        const lastRef = rows && rows[0] ? rows[0].last_ref : null;
        res.json({ total_countries: total, last_refreshed_at: lastRef });
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};




// GET /countries/image
export const getSummaryImage = (req: RequestWithQuery, res: ResponseLike): void => {
    const imagePath = './cache/summary.png';
    if (!fs.existsSync(imagePath)) return res.status(404).json({ error: 'Summary image not found' });
    if (typeof res.sendFile !== 'function') {
        return res.status(501).json({ error: 'sendFile not supported by response object' });
    }
    res.sendFile(imagePath, { root: '.' });
};

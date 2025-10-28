export interface Population {
    population: number;
}

export interface ExchangeRate {
    exchangeRate: number;
}

export function calculateEstimatedGDP(population: number, exchangeRate: number): number {
    if (!exchangeRate || exchangeRate === 0) return 0;
    const randomMultiplier = Math.floor(Math.random() * (2000 - 1000 + 1)) + 1000;
    return (population * randomMultiplier) / exchangeRate;
}

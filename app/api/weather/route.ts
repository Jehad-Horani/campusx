import { NextResponse } from 'next/server';

const ASU_LAT = 32.0403;
const ASU_LNG = 35.9014;

function describeWmoCode(code: number, isDay: boolean): { condition: string; advisory: string } {
  if (code === 0) {
    return {
      condition: isDay ? 'Clear & Sunny' : 'Clear Night',
      advisory: isDay
        ? 'Clear skies across Shafa Badran — great visibility for walking between ASU buildings.'
        : 'Clear evening sky over ASU Shafa Badran campus.',
    };
  }
  if (code === 1 || code === 2) {
    return {
      condition: isDay ? 'Partly Cloudy' : 'Partly Cloudy Night',
      advisory: 'Comfortable walking conditions across ASU campus walkways.',
    };
  }
  if (code === 3) {
    return {
      condition: 'Overcast',
      advisory: 'Cloudy sky over Shafa Badran — ideal temperatures for campus walks.',
    };
  }
  if (code === 45 || code === 48) {
    return {
      condition: 'Foggy / Misty',
      advisory: 'Reduced visibility around Shafa Badran hilltops; allow an extra minute between classes.',
    };
  }
  if (code >= 51 && code <= 57) {
    return {
      condition: 'Light Drizzle',
      advisory: 'Light drizzle reported near ASU — stick to covered paths between buildings.',
    };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      condition: code >= 65 || code === 82 ? 'Heavy Rain' : 'Rain Showers',
      advisory: 'Rain on ASU campus — carry an umbrella and allow +2 mins walking buffer.',
    };
  }
  if (code >= 71 && code <= 77) {
    return {
      condition: 'Snow / Sleet',
      advisory: 'Cold wintry precipitation in Shafa Badran — take extra care on outdoor stairs.',
    };
  }
  if (code >= 95) {
    return {
      condition: 'Thunderstorm',
      advisory: 'Stormy weather alert — stay inside college buildings until showers ease.',
    };
  }
  return {
    condition: 'Mild Campus Weather',
    advisory: 'Current conditions at ASU Shafa Badran campus.',
  };
}

interface WeatherPayload {
  temperatureC: number;
  feelsLikeC?: number;
  humidity?: number;
  windKmh?: number;
  weatherCode?: number;
  isDay?: boolean;
  condition: string;
  advisory: string;
  updatedAt: string;
  isLive: boolean;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedWeather: { payload: WeatherPayload; expiresAt: number } | null = null;

function describeMetNoSymbol(symbolCode: string): { condition: string; advisory: string; isDay: boolean } {
  const s = symbolCode.toLowerCase();
  const isDay = !s.includes('night');
  if (s.includes('thunder')) {
    return {
      condition: 'Thunderstorm',
      advisory: 'Stormy weather alert — stay inside college buildings until showers ease.',
      isDay,
    };
  }
  if (s.includes('snow') || s.includes('sleet')) {
    return {
      condition: 'Snow / Sleet',
      advisory: 'Cold wintry precipitation in Shafa Badran — take extra care on outdoor stairs.',
      isDay,
    };
  }
  if (s.includes('heavyrain')) {
    return {
      condition: 'Heavy Rain',
      advisory: 'Rain on ASU campus — carry an umbrella and allow +2 mins walking buffer.',
      isDay,
    };
  }
  if (s.includes('rain') || s.includes('drizzle')) {
    return {
      condition: 'Rain Showers',
      advisory: 'Rain on ASU campus — carry an umbrella and allow +2 mins walking buffer.',
      isDay,
    };
  }
  if (s.includes('fog')) {
    return {
      condition: 'Foggy / Misty',
      advisory: 'Reduced visibility around Shafa Badran hilltops; allow an extra minute between classes.',
      isDay,
    };
  }
  if (s.includes('clearsky')) {
    return {
      condition: isDay ? 'Clear & Sunny' : 'Clear Night',
      advisory: isDay
        ? 'Clear skies across Shafa Badran — great visibility for walking between ASU buildings.'
        : 'Clear evening sky over ASU Shafa Badran campus.',
      isDay,
    };
  }
  if (s.includes('partlycloudy') || s.includes('fair')) {
    return {
      condition: isDay ? 'Partly Cloudy' : 'Partly Cloudy Night',
      advisory: 'Comfortable walking conditions across ASU campus walkways.',
      isDay,
    };
  }
  return {
    condition: 'Overcast',
    advisory: 'Cloudy sky over Shafa Badran — ideal temperatures for campus walks.',
    isDay,
  };
}

async function fetchFromOpenMeteo(): Promise<WeatherPayload | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${ASU_LAT}&longitude=${ASU_LNG}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day` +
      `&timezone=Asia%2FAmman`;

    const response = await fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });

    if (!response.ok) return null;

    const data = await response.json();
    const cur = data?.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    const wmoCode = typeof cur.weather_code === 'number' ? cur.weather_code : 0;
    const isDay = cur.is_day !== 0;
    const { condition, advisory } = describeWmoCode(wmoCode, isDay);

    return {
      temperatureC: Math.round(cur.temperature_2m),
      feelsLikeC:
        typeof cur.apparent_temperature === 'number'
          ? Math.round(cur.apparent_temperature)
          : undefined,
      humidity:
        typeof cur.relative_humidity_2m === 'number'
          ? Math.round(cur.relative_humidity_2m)
          : undefined,
      windKmh:
        typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : undefined,
      weatherCode: wmoCode,
      isDay,
      condition,
      advisory,
      updatedAt: cur.time || new Date().toISOString(),
      isLive: true,
    };
  } catch {
    return null;
  }
}

async function fetchFromMetNo(): Promise<WeatherPayload | null> {
  try {
    const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${ASU_LAT}&lon=${ASU_LNG}`;
    const response = await fetch(url, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CampusX-ASU-Weather/1.0 (https://campusx.asu.edu.jo)',
      },
      signal: AbortSignal.timeout(4500),
    });

    if (!response.ok) return null;

    const data = await response.json();
    const first = data?.properties?.timeseries?.[0];
    const details = first?.data?.instant?.details;
    if (!details || typeof details.air_temperature !== 'number') return null;

    const symbolCode =
      first?.data?.next_1_hours?.summary?.symbol_code ||
      first?.data?.next_6_hours?.summary?.symbol_code ||
      'fair_day';
    const { condition, advisory, isDay } = describeMetNoSymbol(String(symbolCode));

    return {
      temperatureC: Math.round(details.air_temperature),
      humidity:
        typeof details.relative_humidity === 'number'
          ? Math.round(details.relative_humidity)
          : undefined,
      windKmh:
        typeof details.wind_speed === 'number'
          ? Math.round(details.wind_speed * 3.6)
          : undefined,
      isDay,
      condition,
      advisory,
      updatedAt: first?.time || new Date().toISOString(),
      isLive: true,
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const now = Date.now();
  if (cachedWeather && cachedWeather.expiresAt > now) {
    return NextResponse.json(cachedWeather.payload);
  }

  const live = (await fetchFromOpenMeteo()) ?? (await fetchFromMetNo());
  if (live) {
    cachedWeather = { payload: live, expiresAt: now + CACHE_TTL_MS };
    return NextResponse.json(live);
  }

  if (cachedWeather) {
    return NextResponse.json({
      ...cachedWeather.payload,
      isLive: false,
    });
  }

  return NextResponse.json(
    {
      temperatureC: 19,
      condition: 'ASU Campus Weather',
      advisory: 'Live weather telemetry temporarily unavailable — check connection.',
      updatedAt: new Date().toISOString(),
      isLive: false,
    },
    { status: 200 }
  );
}

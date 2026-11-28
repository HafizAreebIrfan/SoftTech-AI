export interface WeatherBlockProps {
  data?: unknown;
  /** Selected forecast rows; an empty list is authoritative. */
  records?: readonly unknown[];
  title?: string;
  subtitle?: string;
}

export interface WeatherTemperature {
  value: number;
  unit: "°C" | "°F";
}

export interface WeatherCondition {
  text?: string;
  icon?: string;
}

interface WeatherReadings {
  condition?: WeatherCondition;
  humidity?: number;
  windKph?: number;
  rainChance?: number;
  uv?: number;
}

export interface CurrentWeather extends WeatherReadings {
  temperature?: WeatherTemperature;
  feelsLike?: WeatherTemperature;
}

export interface ForecastDay extends WeatherReadings {
  date: string;
  high?: WeatherTemperature;
  low?: WeatherTemperature;
  average?: WeatherTemperature;
}

export interface WeatherData {
  location?: string;
  current?: CurrentWeather;
  forecast: ForecastDay[];
}

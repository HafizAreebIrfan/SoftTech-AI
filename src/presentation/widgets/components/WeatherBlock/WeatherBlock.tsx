import React, { useState } from "react";
import styles from "../../../../styles/weatherblock.module.css";
import {
  getWeatherConditionSvg,
  HumidityIcon,
  RainIcon,
  UvIcon,
  WindIcon,
} from "../../../../assets/icons/WeatherIcons";
import { normalizeWeatherData } from "./weatherData";
import type { WeatherBlockProps, WeatherCondition } from "./weather.types";

export type { WeatherBlockProps } from "./weather.types";

const ConditionIcon = ({ condition, size }: { condition: WeatherCondition; size: number }) => {
  const [failedSrc, setFailedSrc] = useState<string>();
  const { icon, text } = condition;
  return icon && icon !== failedSrc ? (
    <img
      src={icon}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(icon)}
    />
  ) : getWeatherConditionSvg(text, size);
};

export const WeatherBlock: React.FC<WeatherBlockProps> = ({ data, records }) => {
  const { location, current, forecast } = normalizeWeatherData(data, records);
  const { temperature, condition, humidity, windKph, rainChance, uv, feelsLike } = current ?? {};

  return (
    <div className={styles.container}>
      <div className={styles.heroCard}>
        <div className={styles.heroLeft}>
          {condition && (
            <div className={styles.weatherIcon} aria-hidden="true">
              <ConditionIcon condition={condition} size={48} />
            </div>
          )}

          <div>
            {temperature && (
              <div className={styles.tempValue}>
                {temperature.value}
                <span className={styles.tempUnit}>{temperature.unit}</span>
              </div>
            )}
            <div className={styles.conditionText}>
              {condition?.text ?? (current ? "Current condition not provided" : "Current conditions unavailable")}
            </div>
            {current && !temperature && (
              <div className={styles.feelsLikeText}>Current temperature unavailable</div>
            )}
            {feelsLike && (
              <div className={styles.feelsLikeText}>
                Feels like {feelsLike.value}{feelsLike.unit}
              </div>
            )}
            <div className={styles.locationText}>{location ?? "Location not provided"}</div>
          </div>
        </div>

        {(humidity !== undefined || windKph !== undefined || rainChance !== undefined || uv !== undefined) && (
          <div className={styles.badgeGrid}>
            {humidity !== undefined && (
              <div className={styles.badge}>
                <HumidityIcon size={16} />
                Humidity: <span className={styles.badgeValue}>{humidity}%</span>
              </div>
            )}
            {windKph !== undefined && (
              <div className={styles.badge}>
                <WindIcon size={16} />
                Wind: <span className={styles.badgeValue}>{windKph} km/h</span>
              </div>
            )}
            {rainChance !== undefined && (
              <div className={styles.badge}>
                <RainIcon size={16} />
                Rain Chance: <span className={styles.badgeValue}>{rainChance}%</span>
              </div>
            )}
            {uv !== undefined && (
              <div className={styles.badge}>
                <UvIcon size={16} />
                UV Index: <span className={styles.badgeValue}>{uv}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className={styles.forecastContainer}>
        <h4 className={styles.forecastTitle}>Daily Forecast</h4>
        {forecast.length === 0 ? (
          <div className={styles.locationText}>No daily forecast available</div>
        ) : (
          <div className={styles.forecastGrid}>
            {forecast.map(({ date, high, low, average, condition, rainChance, humidity, windKph, uv }, index) => (
              <div key={`${date}-${index}`} className={styles.forecastCard}>
                <time dateTime={date} className={styles.forecastDate}>{date}</time>
                {condition && (
                  <>
                    <div className={styles.forecastIcon} aria-hidden="true">
                      <ConditionIcon condition={condition} size={28} />
                    </div>
                    {condition.text && <span className={styles.locationText}>{condition.text}</span>}
                  </>
                )}
                {(high || low) && (
                  <div className={styles.forecastTemps}>
                    {high && <span className={styles.maxTemp}>High {high.value}{high.unit}</span>}
                    {low && <span className={styles.minTemp}>Low {low.value}{low.unit}</span>}
                  </div>
                )}
                {average && <span className={styles.feelsLikeText}>Average {average.value}{average.unit}</span>}
                {rainChance !== undefined && <span className={styles.forecastRain}>Rain: {rainChance}%</span>}
                {humidity !== undefined && <span className={styles.feelsLikeText}>Avg. humidity: {humidity}%</span>}
                {windKph !== undefined && <span className={styles.feelsLikeText}>Max wind: {windKph} km/h</span>}
                {uv !== undefined && <span className={styles.feelsLikeText}>UV index: {uv}</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

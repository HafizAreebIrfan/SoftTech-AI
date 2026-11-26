import { isAdminCurrencyRecorded, useAdminCharts } from "../../../../../hooks/useAdminData";
import { DashboardSkeleton } from "../../../../components/common/DashboardSkeleton";
import ui from "../../../../../styles/workspace.module.css";
import styles from "../../../../../styles/adminAnalytics.module.css";
import type { AdminDataSeriesProps, SeriesValuesProps } from "../../../../../interfaces/common/adminDataSeries.interface";

function SeriesValues({ values }: SeriesValuesProps) {
  const entries = Object.entries(values).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  const { max, min } = entries.reduce((range, [, value]) => ({ min: Math.min(range.min, value), max: Math.max(range.max, value) }), { min: 0, max: 1 });
  return !entries.length ? <p className={ui.help}>No recorded values for this chart.</p> : <>{entries.map(([year, value]) => <div className={styles.seriesRow} key={year}><span>{year}</span><meter min={min} max={max} value={value} aria-label={`${year}: ${value.toLocaleString()}`} /><strong>{value.toLocaleString()}</strong></div>)}</>;
}

export function AdminDataSeries({ field, title }: AdminDataSeriesProps) {
  const query = useAdminCharts();
  const values = query.data?.[field];
  const currencies = query.data?.revenueByCurrencyAndYear;
  const currency = query.data?.paymentCurrency ?? null;
  const currencyEntries = currencies == null ? null : Object.entries(currencies).sort(([a], [b]) => a.localeCompare(b));
  const recordedCurrencies = currencyEntries?.filter(([code]) => isAdminCurrencyRecorded(code));
  const hasUnknownCurrency = currencyEntries?.some(([code]) => !isAdminCurrencyRecorded(code));
  return <div className={`${ui.panelBody} ${styles.series}`} role="group" aria-label={title}>
    {query.isPending ? <DashboardSkeleton variant="chart" label={`Loading ${title.toLowerCase()}`} /> : query.isError ? <div className={styles.feedback} role="alert"><p className={ui.error}>Chart data could not be loaded.</p><button type="button" className={ui.button} disabled={query.isFetching} onClick={() => void query.refetch()}>Retry chart data</button></div> : field === "revenueByYear" && recordedCurrencies != null ? <>
      {recordedCurrencies.map(([code, amounts]) => <section className={styles.series} key={code} aria-label={`Recorded amounts in ${code}`}><h3 className={ui.panelTitle}>{code}</h3><SeriesValues values={amounts} /></section>)}
      {!recordedCurrencies.length && !hasUnknownCurrency && <p className={ui.help}>No recorded payment amounts returned.</p>}
      {hasUnknownCurrency && <p className={ui.help}>Some recorded amounts have an unknown currency and are not displayed. They may not be comparable.</p>}
    </> : field === "revenueByYear" && !isAdminCurrencyRecorded(currency) ? <p className={ui.help}>Currency breakdown was not returned. Combined payment amounts are not displayed.</p> : values == null ? <p className={ui.help}>This chart was not returned by the server.</p> : <>{field === "revenueByYear" && <h3 className={ui.panelTitle}>{currency}</h3>}<SeriesValues values={values} /></>}
    <p className={ui.help}>{field === "companyGrowthByYear" ? "Company registrations grouped by year from the database." : "Recorded amount sums by year, separated by recorded currency. Each currency has its own chart scale. These are not currency-converted revenue or verified settlements."}</p>
  </div>;
}

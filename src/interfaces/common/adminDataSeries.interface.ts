export interface SeriesValuesProps {
  values: Record<string, number>;
}

export interface AdminDataSeriesProps {
  field: "companyGrowthByYear" | "revenueByYear";
  title: string;
}

import type { IconProps } from "../../types/icontypes";
import { ActivityIcon, BarChartIcon, BoxIcon, CreditCardIcon, DownloadIcon, InfoIcon } from "./WorkspaceIcons";
import BuildingIcon from "./BuildingIcon";
import DatabaseIcon from "./DatabaseIcon";
import CheckIcon from "./CheckIcon";
import EyeIcon from "./EyeIcon";
import SearchIcon from "./SearchIcon";
import SlidersIcon from "./SlidersIcon";
import RatingStarIcon from "./RatingStarIcon";
import TrendingUpIcon from "./TrendingUpIcon";
import LeftArrowIcon from "./LeftArrow";
import RightArrowIcon from "./RightArrow";
import Plus from "./Plus";

const icons = {
  corporate_fare: BuildingIcon, hub: BoxIcon, payments: CreditCardIcon,
  memory: ActivityIcon, more_horiz: InfoIcon, search: SearchIcon,
  arrow_back: LeftArrowIcon, api: BoxIcon, check_circle: CheckIcon,
  search_activity: BarChartIcon, database: DatabaseIcon, download: DownloadIcon,
  filter_list: SlidersIcon, add: Plus, trending_up: TrendingUpIcon,
  star: RatingStarIcon, visibility: EyeIcon, chevron_left: LeftArrowIcon,
  chevron_right: RightArrowIcon,
} as const;
export function NamedIcon({ name, ...props }: IconProps & { name: string }) {
  const Icon = icons[name as keyof typeof icons] || InfoIcon;
  return <Icon {...props} />;
}

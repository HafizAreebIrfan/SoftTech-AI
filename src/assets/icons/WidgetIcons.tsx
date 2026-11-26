import type { ReactNode, SVGProps } from "react";

type WidgetIconProps = SVGProps<SVGSVGElement> & { size?: number };

const Svg = ({
  size = 18,
  children,
  ...props
}: WidgetIconProps & { children: ReactNode }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden={props["aria-label"] ? undefined : true}
    focusable="false"
    {...props}
  >
    {children}
  </svg>
);

export const ImagePlaceholderIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9" r="1.6" />
    <path d="m4 17 5-5 4 4 3-3 4 4" />
  </Svg>
);

export const MapIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6ZM9 3v15M15 6v15" />
  </Svg>
);

export const CalendarIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 11h18M8 15h2M14 15h2M8 18h2" />
  </Svg>
);

export const UsersIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 21v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M21 21v-2a6 6 0 0 0-4-5.65" />
  </Svg>
);

export const CarIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="m5 11 2-7h10l2 7M3 11h18v8H3zM5 19v2M19 19v2M6 15h2M16 15h2" />
  </Svg>
);

export const FileTextIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="M14 2H5v20h14V7l-5-5ZM14 2v5h5M8 12h8M8 16h8" />
  </Svg>
);

export const MinusIcon = (props: WidgetIconProps) => (
  <Svg {...props}><path d="M5 12h14" /></Svg>
);

export const FlagIcon = (props: WidgetIconProps) => (
  <Svg {...props}><path d="M4 22V3c5-4 11 4 16 0v11c-5 4-11-4-16 0" /></Svg>
);

export const IdCardIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <circle cx="8" cy="10" r="2" />
    <path d="M5 16a3 3 0 0 1 6 0M15 9h4M15 13h4M15 17h2" />
  </Svg>
);

export const ClockIcon = (props: WidgetIconProps) => (
  <Svg {...props}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>
);

export const GearIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="m9 3-.5 3-2 1-2.5-1-2 4 2.5 2v2L2 16l2 4 2.5-1 2 1 .5 3h6l.5-3 2-1 2.5 1 2-4-2.5-2v-2L22 10l-2-4-2.5 1-2-1L15 3Z" transform="translate(1 0) scale(.92)" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const FuelIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="M3 21h12M5 21V3h8v18M5 9h8M13 12h3v5a2 2 0 0 0 4 0V8l-3-3M18 6l-1 2 3 2" />
  </Svg>
);

export const RoadIcon = (props: WidgetIconProps) => (
  <Svg {...props}><path d="M7 3 3 21M17 3l4 18M12 3v3M12 10v4M12 18v3" /></Svg>
);

export const TagIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="M3 3h8l10 10-8 8L3 11V3Z" />
    <circle cx="7.5" cy="7.5" r="1" />
  </Svg>
);

export const TruckIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="M3 17H2V4h12v13H8M14 8h4l4 5v4h-3M14 17h1" />
    <circle cx="6" cy="17" r="2" /><circle cx="17" cy="17" r="2" />
  </Svg>
);

export const UndoIcon = (props: WidgetIconProps) => (
  <Svg {...props}><path d="m9 4-6 6 6 6M3 10h12a6 6 0 0 1 0 12" /></Svg>
);

export const LeafIcon = (props: WidgetIconProps) => (
  <Svg {...props}>
    <path d="M20 3c1 6 1 11-3 15a8 8 0 0 1-11-11c4-4 9-3 14-4ZM3 21 15 9" />
  </Svg>
);

export const CircleIcon = (props: WidgetIconProps) => (
  <Svg {...props}><circle cx="12" cy="12" r="7" fill="currentColor" stroke="none" /></Svg>
);

export const SortIcon = (props: WidgetIconProps) => (
  <Svg {...props}><path d="M8 3v18m-4-4 4 4 4-4M16 21V3m-4 4 4-4 4 4" /></Svg>
);

export const DollarSignIcon = (props: WidgetIconProps) => (
  <Svg {...props}><path d="M12 2v20M17 5H9a4 4 0 0 0 0 8h6a4 4 0 0 1 0 8H6" /></Svg>
);

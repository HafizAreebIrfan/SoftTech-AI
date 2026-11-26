import type { ReactNode, SVGProps } from "react";

type Props = Omit<SVGProps<SVGSVGElement>, "color"> & { size?: number; color?: string };
const Svg = ({ size = 18, color = "currentColor", children, ...props }: Props & { children: ReactNode }) => <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden={props["aria-label"] ? undefined : true} {...props}>{children}</svg>;

export const ActivityIcon = (props: Props) => <Svg {...props}><path d="M3 12h4l3-8 4 16 3-8h4" /></Svg>;
export const ArrowUpRightIcon = (props: Props) => <Svg {...props}><path d="M7 17 17 7M7 7h10v10" /></Svg>;
export const BoxIcon = (props: Props) => <Svg {...props}><path d="m12 3 9 5v8l-9 5-9-5V8l9-5ZM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5" /></Svg>;
export const BracesIcon = (props: Props) => <Svg {...props}><path d="M8 3H6v6c0 2-1 3-3 3 2 0 3 1 3 3v6h2M16 3h2v6c0 2 1 3 3 3-2 0-3 1-3 3v6h-2" /></Svg>;
export const CreditCardIcon = (props: Props) => <Svg {...props}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M2 9h20M6 15h4" /></Svg>;
export const LogOutIcon = (props: Props) => <Svg {...props}><path d="M9 4H4v16h5M14 8l4 4-4 4M8 12h13" /></Svg>;
export const InfoIcon = (props: Props) => <Svg {...props}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></Svg>;
export const PencilIcon = (props: Props) => <Svg {...props}><path d="m15 4 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14v6Z" /></Svg>;
export const DownloadIcon = (props: Props) => <Svg {...props}><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></Svg>;
export const ExternalLinkIcon = (props: Props) => <Svg {...props}><path d="M14 3h7v7M10 14 21 3M10 3H4v17h16v-6" /></Svg>;
export const FileArchiveIcon = (props: Props) => <Svg {...props}><path d="M14 2H5v20h14V7l-5-5ZM14 2v5h5M9 3v2m0 2v2m0 2v2" /><rect x="7" y="15" width="4" height="4" rx="1" /></Svg>;
export const SaveIcon = (props: Props) => <Svg {...props}><path d="M4 3h13l4 4v14H3V3h1ZM7 3v6h9V3M7 21v-8h10v8" /></Svg>;
export const FileJsonIcon = (props: Props) => <Svg {...props}><path d="M14 2H5v20h14V7l-5-5ZM14 2v5h5M10 11H8v2l-1 1 1 1v2h2M14 11h2v2l1 1-1 1v2h-2" /></Svg>;
export const TableIcon = (props: Props) => <Svg {...props}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></Svg>;
export const BarChartIcon = (props: Props) => <Svg {...props}><path d="M3 3v18h18M7 16v-4M12 16V7M17 16v-7" /></Svg>;

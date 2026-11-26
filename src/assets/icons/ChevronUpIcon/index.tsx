import React from 'react';
import { IconProps } from "../../../types/icontypes";

const ChevronUpIcon: React.FC<IconProps> = ({ size = 18, color = "currentColor", focused: _focused, ...svgProps }) => {
  return (
    <svg aria-hidden={svgProps["aria-label"] ? undefined : true} focusable="false" {...svgProps}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 15l-6-6-6 6" />
    </svg>
  );
}

export default ChevronUpIcon;

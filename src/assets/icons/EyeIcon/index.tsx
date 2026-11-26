import React from 'react';
import { IconProps } from "../../../types/icontypes";

const EyeIcon: React.FC<IconProps> = ({ size = 24, color = "currentColor", focused: _focused, ...svgProps }) => {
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
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default EyeIcon;

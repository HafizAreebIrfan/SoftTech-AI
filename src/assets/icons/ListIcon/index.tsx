import React from 'react';
import { IconProps } from "../../../types/icontypes";

const ListIcon: React.FC<IconProps> = ({ size = 24, color = "currentColor", focused: _focused, ...svgProps }) => {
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
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

export default ListIcon;

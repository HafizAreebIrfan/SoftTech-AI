import React from 'react';
import { IconProps } from "../../../types/icontypes";

const SparklesIcon: React.FC<IconProps> = ({ size = 18, color = "currentColor", focused: _focused, ...svgProps }) => {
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
      <path d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
    </svg>
  );
}

export default SparklesIcon;

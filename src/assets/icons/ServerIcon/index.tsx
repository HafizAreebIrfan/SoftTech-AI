import React from 'react';
import { IconProps } from "../../../types/icontypes";


const ServerIcon: React.FC<IconProps> = ({ size = 18, color = "currentColor", focused: _focused, ...svgProps }) => {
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
            <rect width="20" height="8" x="2" y="2" rx="2" ry="2" /><rect width="20" height="8" x="2" y="14" rx="2" ry="2" /><line x1="6" x2="6.01" y1="6" y2="6" /><line x1="6" x2="6.01" y1="18" y2="18" />
        </svg>
    );
}

export default ServerIcon;

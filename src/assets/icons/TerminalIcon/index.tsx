import React from 'react';
import { IconProps } from "../../../types/icontypes";


const TerminalIcon: React.FC<IconProps> = ({ size = 18, color = "currentColor", focused: _focused, ...svgProps }) => {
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
            <polyline points="4 17 10 11 4 5" /><line x1="12" x2="20" y1="19" y2="19" />
        </svg>
    );
}

export default TerminalIcon;

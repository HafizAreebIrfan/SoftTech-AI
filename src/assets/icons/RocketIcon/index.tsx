import React from 'react';
import { IconProps } from "../../../types/icontypes";


const RocketIcon: React.FC<IconProps> = ({ size = 18, color = "currentColor", focused: _focused, ...svgProps }) => {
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
            <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /><path d="M9 15 2 12s3-1 7-3Z" /><path d="M15 9 12 2s-1 3-3 7Z" />
        </svg>
    );
}

export default RocketIcon;

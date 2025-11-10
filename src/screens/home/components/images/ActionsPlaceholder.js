import * as React from 'react';

export default function ActionsPlaceholder(props) {
  const { width = 150, height = 150, primary } = props;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      viewBox="0 0 200 200">
      <defs>
        <clipPath id="clip-Actions">
          <rect width="200" height="200" />
        </clipPath>
      </defs>
      <g id="Actions" clipPath="url(#clip-Actions)">
        <g
          id="Group_1525"
          data-name="Group 1525"
          transform="translate(25 25)">
          <rect
            id="Rectangle_1"
            width="150"
            height="150"
            rx="15"
            fill="none"
            stroke="#020d88"
            strokeWidth="8"
          />
          <path
            id="Check_Path"
            d="M40,80 L65,105 L110,60"
            fill="none"
            stroke="#020d88"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        <circle
          id="Ellipse_1115"
          data-name="Ellipse 1115"
          cx="34.5"
          cy="34.5"
          r="34.5"
          transform="translate(122 13)"
          fill="#fff"
        />
        <circle
          id="primary"
          cx="34.5"
          cy="34.5"
          r="34.5"
          transform="translate(122 13)"
          fill={primary}
          opacity="0.35"
        />
      </g>
    </svg>
  );
}
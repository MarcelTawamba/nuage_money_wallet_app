import * as React from 'react';

export default function TransactionPlaceholder(props) {
  const { width = 150, height = 150, primary } = props;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      viewBox="0 0 200 200">
      <defs>
        <clipPath id="clip-Transactions">
          <rect width="200" height="200" />
        </clipPath>
      </defs>
      <g id="Transactions" clipPath="url(#clip-Transactions)">
        <g
          id="Group_Transaction"
          data-name="Group Transaction"
          transform="translate(25 40)">
          {/* Main transaction card/receipt */}
          <rect
            id="Card_Background"
            x="0"
            y="0"
            width="150"
            height="120"
            rx="8"
            ry="8"
            fill="none"
            stroke="#020d88"
            strokeWidth="6"
          />
          {/* Transaction lines */}
          <line
            x1="20"
            y1="25"
            x2="130"
            y2="25"
            stroke="#020d88"
            strokeWidth="4"
            opacity="0.6"
          />
          <line
            x1="20"
            y1="45"
            x2="100"
            y2="45"
            stroke="#020d88"
            strokeWidth="4"
            opacity="0.6"
          />
          <line
            x1="20"
            y1="65"
            x2="120"
            y2="65"
            stroke="#020d88"
            strokeWidth="4"
            opacity="0.6"
          />
          <line
            x1="20"
            y1="85"
            x2="90"
            y2="85"
            stroke="#020d88"
            strokeWidth="4"
            opacity="0.6"
          />
          {/* Amount circle on the right */}
          <circle
            cx="120"
            cy="85"
            r="15"
            fill="none"
            stroke="#020d88"
            strokeWidth="4"
            opacity="0.4"
          />
        </g>
        {/* Primary color accent circle */}
        <circle
          id="Ellipse_Transaction"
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
import React from 'react';
import type { ResourceType } from '../shared/types.ts';

export const RESOURCE_THEME: Record<
  ResourceType,
  { bg: string; border: string; accent: string; label: string }
> = {
  lumber: {
    bg: '#E8F2EC',
    border: '#8AB89B',
    accent: '#235E3A',
    label: 'Lumber',
  },
  brick: {
    bg: '#F8EAE4',
    border: '#D4947A',
    accent: '#A94324',
    label: 'Brick',
  },
  wool: {
    bg: '#F2F6E8',
    border: '#B5C98B',
    accent: '#547326',
    label: 'Wool',
  },
  grain: {
    bg: '#FBF4DE',
    border: '#DEC06B',
    accent: '#9E7312',
    label: 'Grain',
  },
  ore: {
    bg: '#ECEFF3',
    border: '#A4B0C0',
    accent: '#465466',
    label: 'Ore',
  },
};

export const ResourceIcon: React.FC<{
  resource: ResourceType;
  size?: number;
  className?: string;
}> = ({ resource, size = 18, className = '' }) => {
  switch (resource) {
    case 'lumber':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 2L5.5 11H9.5L4.5 18H19.5L14.5 11H18.5L12 2Z" fill="#235E3A" />
          <rect x="10.5" y="18" width="3" height="4" rx="0.6" fill="#6D4527" />
        </svg>
      );
    case 'brick':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <rect x="3" y="5" width="8.5" height="4.5" rx="1" fill="#B64928" />
          <rect x="12.5" y="5" width="8.5" height="4.5" rx="1" fill="#C95936" />
          <rect x="7" y="10.5" width="10" height="4.5" rx="1" fill="#9E3C1F" />
          <rect x="3" y="16" width="8.5" height="4.5" rx="1" fill="#C95936" />
          <rect x="12.5" y="16" width="8.5" height="4.5" rx="1" fill="#B64928" />
        </svg>
      );
    case 'wool':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M7.5 16.5C5.2 16.5 3.5 14.8 3.5 12.6C3.5 10.9 4.6 9.5 6.1 9C6.5 6.7 8.5 5 11 5C12.8 5 14.4 5.9 15.3 7.3C15.8 7.1 16.3 7 16.8 7C19.1 7 20.8 8.8 20.8 11.1C20.8 11.6 20.7 12.1 20.5 12.5C20.8 13.1 21 13.7 21 14.3C21 16 19.6 17.3 17.8 17.3H7.5V16.5Z"
            fill="#5E7E2D"
          />
          <circle cx="9.5" cy="11.5" r="2.2" fill="#F7FAF0" opacity="0.85" />
          <circle cx="13.5" cy="10.5" r="2.5" fill="#F7FAF0" opacity="0.9" />
          <circle cx="15.8" cy="13.2" r="2" fill="#F7FAF0" opacity="0.8" />
        </svg>
      );
    case 'grain':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 21V6" stroke="#9E7312" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="12" cy="4.5" rx="1.8" ry="2.6" fill="#D59E20" />
          <ellipse
            cx="8.8"
            cy="8.5"
            rx="1.6"
            ry="2.5"
            transform="rotate(-28 8.8 8.5)"
            fill="#E3B132"
          />
          <ellipse
            cx="15.2"
            cy="8.5"
            rx="1.6"
            ry="2.5"
            transform="rotate(28 15.2 8.5)"
            fill="#E3B132"
          />
          <ellipse
            cx="8.6"
            cy="13"
            rx="1.6"
            ry="2.5"
            transform="rotate(-28 8.6 13)"
            fill="#D59E20"
          />
          <ellipse
            cx="15.4"
            cy="13"
            rx="1.6"
            ry="2.5"
            transform="rotate(28 15.4 13)"
            fill="#D59E20"
          />
        </svg>
      );
    case 'ore':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path d="M3.5 18.5L9.5 6.5L14 13L16.5 9.5L21 18.5H3.5Z" fill="#526173" />
          <path d="M9.5 6.5L12 10.2L9.5 12.2L7 10.5L9.5 6.5Z" fill="#B7C4D4" />
          <path d="M16.5 9.5L18.2 13L15.8 14L14.8 11.9L16.5 9.5Z" fill="#CFD9E5" />
        </svg>
      );
  }
};

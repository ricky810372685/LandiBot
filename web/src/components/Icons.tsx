import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

export const MenuIcon: React.FC<IconProps> = ({ size = 16 }) => {
  const renderSize = Math.max(16, size + 1);
  return (
    <svg
      width={renderSize}
      height={renderSize}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 4h6a1 1 0 0 1 1 1v1.2a.8.8 0 0 1-.8.8H8.8a.8.8 0 0 1-.8-.8V5a1 1 0 0 1 1-1z" />
      <path d="M16 5.5h1.5A2 2 0 0 1 19.5 7.5v2.8" />
      <path d="M8 5.5H6.5A2 2 0 0 0 4.5 7.5v11A2 2 0 0 0 6.5 20.5h4.5" />
      <line x1="8.2" y1="11.2" x2="14.2" y2="11.2" />
      <line x1="8.2" y1="14.8" x2="11.6" y2="14.8" />
      <path d="M19.8 13.7a1.5 1.5 0 0 1 0 2.1l-4.5 4.5-2.8.7.7-2.8 4.5-4.5a1.5 1.5 0 0 1 2.1 0z" />
    </svg>
  );
};

export const CloseIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
    <line x1="4" y1="4" x2="12" y2="12" />
    <line x1="12" y1="4" x2="4" y2="12" />
  </svg>
);

export const HeartIcon: React.FC<IconProps & { filled?: boolean }> = ({ size = 15, filled = true }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth={filled ? '1.1' : '1.6'}
    strokeLinejoin="round"
  >
    <path d="M8 13.7S2.3 10 2.3 5.8A3.05 3.05 0 0 1 8 4.15a3.05 3.05 0 0 1 5.7 1.65C13.7 10 8 13.7 8 13.7z" />
  </svg>
);

export const PinIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 17.5s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" />
    <circle cx="10" cy="7.5" r="2" />
  </svg>
);

export const PlaneIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 8.5l12-5-4.5 11-1.8-4.2L2 8.5z" />
  </svg>
);

export const CalendarIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2.5" y="3.5" width="11" height="10" rx="2" />
    <line x1="5.5" y1="2" x2="5.5" y2="4.5" />
    <line x1="10.5" y1="2" x2="10.5" y2="4.5" />
    <line x1="2.5" y1="7" x2="13.5" y2="7" />
  </svg>
);

export const UsersIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="6.2" cy="5.5" r="2.2" />
    <path d="M2.5 13c.4-2 1.8-3 3.7-3s3.3 1 3.7 3" />
    <circle cx="11.2" cy="6.2" r="1.7" />
    <path d="M10.8 10.2c1.4.2 2.4 1.1 2.7 2.8" />
  </svg>
);

export const SlidersIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round">
    <line x1="2.5" y1="5" x2="13.5" y2="5" />
    <circle cx="6" cy="5" r="1.6" fill="#FFFFFF" />
    <line x1="2.5" y1="11" x2="13.5" y2="11" />
    <circle cx="10.5" cy="11" r="1.6" fill="#FFFFFF" />
  </svg>
);

export const WalletIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2.2" y="3.5" width="11.6" height="9.4" rx="2" />
    <path d="M13.8 6.8h-2.9a1.4 1.4 0 0 0 0 2.8h2.9" />
    <circle cx="11" cy="8.2" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);

export const ArrowRightIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <line x1="3.5" y1="9" x2="14.5" y2="9" />
    <polyline points="9.8,4.2 14.5,9 9.8,13.8" />
  </svg>
);

export const ArrowLeftIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <line x1="13" y1="8" x2="3.5" y2="8" />
    <polyline points="7.5,4 3.5,8 7.5,12" />
  </svg>
);

export const TicketIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.5 3h9v10l-2.2-1.4L8 13l-2.3-1.4L3.5 13V3z" />
    <line x1="6" y1="6.4" x2="10" y2="6.4" />
    <line x1="6" y1="9" x2="9" y2="9" />
  </svg>
);

export const EditIcon: React.FC<IconProps> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11.3 2.7a1.5 1.5 0 0 1 2.1 2.1L5.8 12.4l-3 .8.8-3 7.7-7.5z" />
  </svg>
);

export const GridIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <rect x="2.2" y="2.2" width="4.6" height="4.6" rx="1.1" />
    <rect x="9.2" y="2.2" width="4.6" height="4.6" rx="1.1" />
    <rect x="2.2" y="9.2" width="4.6" height="4.6" rx="1.1" />
    <rect x="9.2" y="9.2" width="4.6" height="4.6" rx="1.1" />
  </svg>
);

export const CoverflowIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <rect x="4.5" y="2.5" width="7" height="11" rx="1.4" />
    <line x1="2" y1="4.5" x2="2" y2="11.5" />
    <line x1="14" y1="4.5" x2="14" y2="11.5" />
  </svg>
);

export const UndoIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.5 6.5h6.5a3.5 3.5 0 1 1 0 7H6" />
    <polyline points="6,4 3.5,6.5 6,9" />
  </svg>
);

export const SparkleIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round">
    <path d="M8 2.4l1.3 3.4L12.7 7.1l-3.4 1.3L8 11.8l-1.3-3.4L3.3 7.1l3.4-1.3L8 2.4z" />
  </svg>
);

export const SkipNextIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <polygon points="3.5,3.8 10,8 3.5,12.2" fill="currentColor" stroke="none" />
    <line x1="12" y1="3.8" x2="12" y2="12.2" />
  </svg>
);

export const ReducedMotionIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <circle cx="8" cy="8" r="5.5" />
    <line x1="4.8" y1="8" x2="11.2" y2="8" />
  </svg>
);

export const ClockIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="6" />
    <polyline points="8,4.8 8,8 10.4,9.4" />
  </svg>
);

export const InfoIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <line x1="8" y1="7.2" x2="8" y2="11.2" />
    <circle cx="8" cy="4.6" r="0.7" fill="currentColor" stroke="none" />
  </svg>
);

export const InfoCircleIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round">
    <circle cx="8" cy="8" r="6" />
    <line x1="8" y1="7.2" x2="8" y2="11" />
    <circle cx="8" cy="5" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);

export const ExpandIcon: React.FC<IconProps> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9.5,2.5 13.5,2.5 13.5,6.5" />
    <line x1="8.8" y1="7.2" x2="13.5" y2="2.5" />
    <polyline points="6.5,13.5 2.5,13.5 2.5,9.5" />
    <line x1="7.2" y1="8.8" x2="2.5" y2="13.5" />
  </svg>
);

export const CheckIcon: React.FC<IconProps> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3,8.5 6.5,12 13,4.5" />
  </svg>
);

export const LockIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="7" width="10" height="7" rx="1.8" />
    <path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" />
  </svg>
);

export const ExternalIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6.5 3.5H3.5v9h9v-3" />
    <polyline points="9,2.5 13.5,2.5 13.5,7" />
    <line x1="7.5" y1="8.5" x2="13.5" y2="2.5" />
  </svg>
);

export const SwapIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="11.5,3 14,5.5 11.5,8" />
    <line x1="3" y1="5.5" x2="14" y2="5.5" />
    <polyline points="4.5,13 2,10.5 4.5,8" />
    <line x1="13" y1="10.5" x2="2" y2="10.5" />
  </svg>
);

export const HomeIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.5 12V6.5L8 2.5l5.5 4V12" />
    <line x1="2" y1="12" x2="14" y2="12" />
  </svg>
);

export const WalkIcon: React.FC<IconProps> = ({ size = 11 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="3.2" r="1.3" />
    <path d="M6.5 14l1-4.2 2 1.8v2.4M5 8.5l2.5-2.2 2 1.5 2-.8" />
  </svg>
);

export const FlightIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <path d="M13.6 2.4L9.5 6.5 3.4 4.9 2.2 6.1l4.6 2.7-2.1 2.1-1.7-.3-.8.8 2.3 1.1 1.1 2.3.8-.8-.3-1.7 2.1-2.1 2.7 4.6 1.2-1.2-1.6-6.1 4.1-4.1a.7.7 0 0 0-1-1z" />
  </svg>
);

export const TrainIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="2.2" width="9" height="9.4" rx="2.4" />
    <line x1="3.5" y1="7.2" x2="12.5" y2="7.2" />
    <circle cx="5.8" cy="9.4" r="0.65" fill="currentColor" stroke="none" />
    <circle cx="10.2" cy="9.4" r="0.65" fill="currentColor" stroke="none" />
    <line x1="5.2" y1="11.8" x2="3.8" y2="14" />
    <line x1="10.8" y1="11.8" x2="12.2" y2="14" />
    <line x1="4.5" y1="13.2" x2="11.5" y2="13.2" />
  </svg>
);

export const SubwayIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.8" y="2.6" width="8.4" height="9.2" rx="2" />
    <path d="M6.2 2.6V1.6h3.6v1" />
    <line x1="3.8" y1="7.4" x2="12.2" y2="7.4" />
    <circle cx="6" cy="9.6" r="0.65" fill="currentColor" stroke="none" />
    <circle cx="10" cy="9.6" r="0.65" fill="currentColor" stroke="none" />
    <line x1="5.2" y1="12" x2="4.2" y2="14" />
    <line x1="10.8" y1="12" x2="11.8" y2="14" />
  </svg>
);

export const TaxiIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6.4 3.4h3.2" />
    <path d="M3.2 8.2l1.2-3a1.4 1.4 0 0 1 1.3-.9h4.6a1.4 1.4 0 0 1 1.3.9l1.2 3" />
    <rect x="2.2" y="8.2" width="11.6" height="4.2" rx="1.3" />
    <circle cx="4.8" cy="10.3" r="0.65" fill="currentColor" stroke="none" />
    <circle cx="11.2" cy="10.3" r="0.65" fill="currentColor" stroke="none" />
    <line x1="3.8" y1="12.4" x2="3.8" y2="13.8" />
    <line x1="12.2" y1="12.4" x2="12.2" y2="13.8" />
  </svg>
);

export const BusIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="2.4" width="10" height="9.8" rx="1.8" />
    <line x1="3" y1="7.8" x2="13" y2="7.8" />
    <line x1="6.4" y1="4.4" x2="9.6" y2="4.4" />
    <circle cx="5.4" cy="10" r="0.65" fill="currentColor" stroke="none" />
    <circle cx="10.6" cy="10" r="0.65" fill="currentColor" stroke="none" />
    <line x1="4.6" y1="12.2" x2="4.6" y2="13.8" />
    <line x1="11.4" y1="12.2" x2="11.4" y2="13.8" />
  </svg>
);

export const DriveIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="5.6" />
    <circle cx="8" cy="8" r="1.3" />
    <line x1="2.7" y1="7.2" x2="6.7" y2="7.8" />
    <line x1="13.3" y1="7.2" x2="9.3" y2="7.8" />
    <line x1="8" y1="9.3" x2="8" y2="13.5" />
  </svg>
);

export const PlusIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="8" y1="3" x2="8" y2="13" />
    <line x1="3" y1="8" x2="13" y2="8" />
  </svg>
);

export const ChevronRightIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6,3.5 10.5,8 6,12.5" />
  </svg>
);

export const SettingsIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round">
    <circle cx="8" cy="8" r="2.2" />
    <path d="M8 2v1.6M8 12.4V14M2 8h1.6M12.4 8H14M3.8 3.8l1.1 1.1M11.1 11.1l1.1 1.1M12.2 3.8l-1.1 1.1M4.9 11.1l-1.1 1.1" />
  </svg>
);

export const YenIcon: React.FC<IconProps> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="6" />
    <path d="M5.8 5.6L8 8.2l2.2-2.6M8 8.2V11.8M6 9.6h4" />
  </svg>
);

export const VerifiedIcon: React.FC<IconProps> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="5.5" />
    <polyline points="5.8,8.2 7.3,9.7 10.5,6.5" />
  </svg>
);

export const MailIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3.5" width="12" height="9" rx="1.8" />
    <polyline points="2.5,4.2 8,8.6 13.5,4.2" />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <line x1="3" y1="4.5" x2="13" y2="4.5" />
    <path d="M5.8 4.5V3.2A1.2 1.2 0 0 1 7 2h2a1.2 1.2 0 0 1 1.2 1.2v1.3" />
    <path d="M4.2 4.5l.6 8.2a1.3 1.3 0 0 0 1.3 1.2h3.8a1.3 1.3 0 0 0 1.3-1.2l.6-8.2" />
  </svg>
);

export const RefreshIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M13.2 7.2A5.3 5.3 0 0 0 3.7 5.1" />
    <polyline points="2.8,2.6 3.5,5.3 6.2,4.7" />
    <path d="M2.8 8.8a5.3 5.3 0 0 0 9.5 2.1" />
    <polyline points="13.2,13.4 12.5,10.7 9.8,11.3" />
  </svg>
);

export const CategoryIcon: React.FC<{ id: string; size?: number }> = ({ id, size = 14 }) => {
  switch (id) {
    case 'sights':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M2.5 12.5L6.5 5.5L9.5 10L11.5 7.5L13.5 12.5H2.5Z" />
        </svg>
      );
    case 'food':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 2.5v5.5a2 2 0 0 0 2 2v3.5M11.5 2.5v11M9.5 2.5v4a2 2 0 0 0 2 2" />
        </svg>
      );
    case 'sweets':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6h8v4.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6z" />
          <path d="M11 7h1.5a1.5 1.5 0 0 1 0 3H11" />
        </svg>
      );
    case 'experiences':
      return <SparkleIcon size={size} />;
    case 'events':
      return <CalendarIcon size={size} />;
    case 'shopping':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 5.5h9l-.8 8H4.3l-.8-8z" />
          <path d="M6 5.5V4.2a2 2 0 0 1 4 0v1.3" />
        </svg>
      );
    case 'stays':
    default:
      return <HomeIcon size={size} />;
  }
};

import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

/** Line icons on a 16-unit grid with a 1.5 stroke, drawn at 14 px unless a class says otherwise. */
function icon(name: string, paths: ReactNode) {
  function Icon({ className = "", ...props }: IconProps) {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className={`icon ${className}`}
        {...props}
      >
        {paths}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}

export const NoSiteIcon = icon(
  "NoSiteIcon",
  <>
    <circle cx="8" cy="8" r="5.75" />
    <path d="M3.9 12.1 12.1 3.9" />
  </>,
);
export const AtIcon = icon(
  "AtIcon",
  <>
    <circle cx="8" cy="8" r="2.4" />
    <path d="M10.4 8v1.1a1.7 1.7 0 0 0 3.4 0V8A5.8 5.8 0 1 0 11.5 12.6" />
  </>,
);
export const GlobeIcon = icon(
  "GlobeIcon",
  <>
    <circle cx="8" cy="8" r="5.75" />
    <path d="M2.25 8h11.5M8 2.25c1.6 1.6 2.4 3.5 2.4 5.75S9.6 12.15 8 13.75M8 2.25C6.4 3.85 5.6 5.75 5.6 8s.8 4.15 2.4 5.75" />
  </>,
);
export const NewIcon = icon("NewIcon", <circle cx="8" cy="8" r="4.5" />);
export const ContactedIcon = icon("ContactedIcon", <path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" />);
export const MeetingIcon = icon(
  "MeetingIcon",
  <>
    <rect x="3" y="4" width="10" height="9" rx="1" />
    <path d="M3 7h10M6 2.5V5M10 2.5V5" />
  </>,
);
export const SkippedIcon = icon("SkippedIcon", <path d="M4.5 8h7" />);
export const CheckIcon = icon("CheckIcon", <path d="m3.5 8.5 3 3 6-7" />);
export const CloseIcon = icon("CloseIcon", <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />);
export const UpIcon = icon("UpIcon", <path d="m4.5 10 3.5-3.5 3.5 3.5" />);
export const DownIcon = icon("DownIcon", <path d="m4.5 6 3.5 3.5 3.5-3.5" />);
export const ChevronIcon = icon("ChevronIcon", <path d="m6 4.5 3.5 3.5L6 11.5" />);
export const BackIcon = icon("BackIcon", <path d="M12.5 8h-9M7 4.5 3.5 8 7 11.5" />);
export const CopyIcon = icon(
  "CopyIcon",
  <>
    <rect x="5.5" y="5.5" width="7" height="7" rx="1" />
    <path d="M3.5 10.5v-7h7" />
  </>,
);
export const AlertIcon = icon(
  "AlertIcon",
  <>
    <path d="M8 2.5 14 13H2z" />
    <path d="M8 6.5v3M8 11.2v.1" />
  </>,
);
export const DownloadIcon = icon("DownloadIcon", <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />);
export const PlusIcon = icon("PlusIcon", <path d="M8 3.5v9M3.5 8h9" />);
export const DroppedIcon = icon(
  "DroppedIcon",
  <>
    <path d="M4.5 8h7" />
    <circle cx="8" cy="8" r="5.75" />
  </>,
);
export const PhoneIcon = icon(
  "PhoneIcon",
  <path d="M5.2 2.8 6.6 5.4 5.4 6.6a7 7 0 0 0 4 4l1.2-1.2 2.6 1.4-.6 2.2c-5.3.3-10-4.4-9.6-9.6z" />,
);
export const PinIcon = icon(
  "PinIcon",
  <>
    <path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.8 8 14 8 14z" />
    <circle cx="8" cy="6.5" r="1.6" />
  </>,
);
export const LinkIcon = icon(
  "LinkIcon",
  <path d="M7 9a2.5 2.5 0 0 0 3.5 0l2-2A2.5 2.5 0 0 0 9 3.5l-.7.7M9 7a2.5 2.5 0 0 0-3.5 0l-2 2A2.5 2.5 0 0 0 7 12.5l.7-.7" />,
);
export const MapIcon = icon(
  "MapIcon",
  <>
    <path d="M2.5 4.5 6 3l4 1.5L13.5 3v8.5L10 13l-4-1.5-3.5 1.5z" />
    <path d="M6 3v8.5M10 4.5V13" />
  </>,
);
export const TableIcon = icon(
  "TableIcon",
  <>
    <rect x="2.5" y="3" width="11" height="10" rx="1" />
    <path d="M2.5 6.5h11M2.5 10h11M6.5 6.5V13" />
  </>,
);
export const ColumnsIcon = icon(
  "ColumnsIcon",
  <>
    <rect x="2.5" y="3" width="11" height="10" rx="1" />
    <path d="M6.2 3v10M9.8 3v10" />
  </>,
);
export const FilterIcon = icon("FilterIcon", <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />);
export const TagIcon = icon(
  "TagIcon",
  <>
    <path d="M2.5 2.5h5l6 6-5 5-6-6z" />
    <circle cx="5.5" cy="5.5" r="0.8" />
  </>,
);

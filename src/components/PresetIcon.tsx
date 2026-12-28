import { Suspense, type FC } from "react";
import type { WebsitePreset } from "@/models/websitePreset";
import { ICON_COMPONENTS } from "./iconComponents";

interface PresetIconProps {
  preset: WebsitePreset;
  size?: number;
  className?: string;
}

const PresetIcon: FC<PresetIconProps> = ({ preset, size = 24, className }) => {
  const Icon = ICON_COMPONENTS[preset.id];
  if (!Icon) return <DefaultIcon size={size} className={className} />;

  return (
    <Suspense fallback={<DefaultIcon size={size} className={className} />}>
      <Icon width={size} height={size} fill="currentColor" className={`text-[var(--color-text-h)] ${className ?? ""}`} />
    </Suspense>
  );
};

const DefaultIcon: FC<{ size?: number; className?: string }> = ({ size = 24, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-label="default icon"
    role="img"
  >
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm0-14c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6z" />
  </svg>
);

export default PresetIcon;

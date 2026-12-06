import React from "react";

interface SectionHeaderProps {
  label: string;
  meta?: string;
  right?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  label,
  meta,
  right,
}) => {
  return (
    <div className="flex items-center justify-between gap-4 pb-2 border-b border-line">
      <div className="flex items-baseline gap-2.5">
        <h2 className="tech-label text-ink-secondary">{label}</h2>
        {meta && (
          <span className="font-mono text-[11px] text-ink-muted">{meta}</span>
        )}
      </div>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </div>
  );
};


import { Tooltip, Tag } from "@carbon/react";
import "./DimensionGrains.scss";

const DimensionGrains = ({
  dimensionGrain,
  colorMap,
}: {
  dimensionGrain: any[];
  colorMap: Record<string, string>;
}) => {
  if (!dimensionGrain || dimensionGrain.length === 0) {
    return <span>N/A</span>;
  }

  const visibleTags = dimensionGrain.slice(0, 2);
  const hiddenTags = dimensionGrain.slice(2);
  const remainingCount = hiddenTags.length;

  const getTagColorByDimName = (dimName: string) => colorMap[dimName] || "gray";

  // Comma-joined label of hidden dim names — shown in the Tooltip (same as
  // Forecast Review filter summary bar).
  const hiddenLabel = hiddenTags
    .map((d: any) => d.dim_level_value)
    .join(", ");

  return (
    <div className="dim-grains">
      {visibleTags.map((dim: any, index: number) => (
        <Tag
          key={index}
          type={getTagColorByDimName(dim.dim_name) as any}
          size="sm"
        >
          {dim.dim_level_value}
        </Tag>
      ))}
      {remainingCount > 0 && (
        <Tooltip label={hiddenLabel} align="bottom">
          <button
            type="button"
            className="cds--tooltip__trigger dim-overflow-trigger"
            aria-label={`${remainingCount} more dimensions: ${hiddenLabel}`}
          >
            <Tag type="gray" size="sm">
              +{remainingCount}
            </Tag>
          </button>
        </Tooltip>
      )}
    </div>
  );
};

export default DimensionGrains;

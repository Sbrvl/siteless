type MapLegendProps = { pins: boolean; areas: boolean; showAll: boolean; density: boolean };

/** What the marks on the map mean, bottom right above the controls. Only marks on screen are listed. */
export function MapLegend({ pins, areas, showAll, density }: MapLegendProps) {
  if (!pins && !areas) return null;
  return (
    <div className="map-legend" aria-label="Map legend" role="group">
      {pins && (
        <>
          <span>
            <i className="lg-pin none" />
            No website
          </span>
          <span>
            <i className="lg-pin social" />
            Social only
          </span>
          {showAll && (
            <span>
              <i className="lg-pin site" />
              Has a website
            </span>
          )}
          {density && (
            <span>
              <i className="lg-density" />
              Lead density
            </span>
          )}
        </>
      )}
      {areas && (
        <span>
          <i className="lg-area" />
          Search area
        </span>
      )}
    </div>
  );
}

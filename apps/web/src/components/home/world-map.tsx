"use client";

import { useRouter } from "next/navigation";
import { projectWorld, WORLD_H, WORLD_W } from "@/lib/world";
import { GRATICULE_PATH, LAND_PATH } from "@/lib/world-land";

export type RunMark = {
  id: string;
  city: string;
  leads: number;
  lat: number;
  lng: number;
  live: boolean;
};

/**
 * Every run as a square on a static Equal Earth world map. Labels sit right of the square, or left of
 * it when that would run off the east edge.
 */
export function WorldMap({ marks = [], dim = false }: { marks?: RunMark[]; dim?: boolean }) {
  const router = useRouter();
  return (
    <svg
      className="map"
      viewBox={`-10 -10 ${WORLD_W + 20} ${WORLD_H + 20}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={marks.length ? "World map of past runs" : "World map"}
      style={dim ? { opacity: 0.6 } : undefined}
    >
      <path className="m-grat" d={GRATICULE_PATH} />
      <path className="m-world" d={LAND_PATH} />
      {marks.map((mark) => {
        const [x, y] = projectWorld(mark.lng, mark.lat);
        const flip = x > WORLD_W - 90;
        const href = `/runs/${mark.id}`;
        return (
          <a
            key={mark.id}
            href={href}
            className="run-link"
            aria-label={`${mark.city}, ${mark.leads} leads${mark.live ? ", running now" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              router.push(href);
            }}
          >
            <rect
              className={mark.live ? "run-mark-live" : "run-mark"}
              x={x - 3.5}
              y={y - 3.5}
              width={7}
              height={7}
            />
            <text className="run-label" x={x + (flip ? -8 : 8)} y={y + 4} textAnchor={flip ? "end" : "start"}>
              {mark.city} <tspan className="run-label-2">{mark.leads}</tspan>
            </text>
          </a>
        );
      })}
    </svg>
  );
}
